export const feedUrl = 'https://publicalert.pagasa.dost.gov.ph/feeds/';
const capOrigin = 'https://publicalert.pagasa.dost.gov.ph';

export const warningsFeed = {
  feed: 'warnings',
  kind: 'official-warning',
  source: {
    agency: 'PAGASA-DOST',
    dataset: 'PAGASA public alerts (CAP 1.2 feed)',
    url: feedUrl,
    license: 'CC BY 4.0',
  },
};
// Status follows the last successful check, not the newest alert: a quiet feed is normal.
export const warningsFreshness = { cadenceMs: 5 * 60e3, staleMs: 15 * 60e3, unavailableMs: 60 * 60e3 };

const decode = text =>
  text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const tag = (xml, name) => {
  const match = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml);
  return match ? decode(match[1]).trim() : null;
};
const tags = (xml, name) => [...xml.matchAll(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'g'))].map(match => match[1]);
// CAP text: CR line breaks and **bold** markers become plain readable text.
const plain = text => text?.replace(/\r/g, '').replace(/\*\*/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() ?? null;

// Trust boundary: only the CAP path is taken from the feed, and it is always fetched from PAGASA's own host.
// (Some entries link the same files through a raw server IP.)
export function parseFeed(xml) {
  if (!/<feed[\s>]/.test(xml)) throw new Error('PAGASA feed malformed');
  return tags(xml, 'entry').flatMap(entry => {
    const href = /<link[^>]*type="application\/cap\+xml"[^>]*href="([^"]+)"/.exec(entry)?.[1];
    const path = href && /^\/output\/[a-z]+\/[0-9a-f-]{36}\.cap$/.exec(new URL(decode(href), capOrigin).pathname)?.[0];
    return path ? [{ id: tag(entry, 'id'), url: capOrigin + path }] : [];
  });
}

export function parseCap(xml) {
  if (!/<alert[^>]*urn:oasis:names:tc:emergency:cap:1\.2/.test(xml)) throw new Error('Not a CAP 1.2 alert');
  const info = tags(xml, 'info')[0];
  if (!info) throw new Error('CAP alert without info');
  const identifier = tag(xml, 'identifier'), sent = tag(xml, 'sent');
  if (!identifier || Number.isNaN(Date.parse(sent))) throw new Error('CAP alert missing identifier or sent');
  const parameters = Object.fromEntries(tags(info, 'parameter').map(p => [tag(p, 'valueName'), tag(p, 'value')]));
  const signal = Number(parameters['Public Storm Warning Signal Level']);
  const expires = tag(info, 'expires');
  return {
    identifier,
    sent: new Date(sent).toISOString(),
    status: tag(xml, 'status'),
    msgType: tag(xml, 'msgType'),
    // "sender,identifier,sent" triples separated by spaces.
    references: (tag(xml, 'references') ?? '').split(/\s+/).filter(Boolean).map(ref => ref.split(',')[1]).filter(Boolean),
    event: tag(info, 'event'),
    headline: tag(info, 'headline'),
    description: plain(tag(info, 'description')),
    instruction: plain(tag(info, 'instruction')),
    urgency: tag(info, 'urgency'),
    severity: tag(info, 'severity'),
    certainty: tag(info, 'certainty'),
    responseType: tag(info, 'responseType'),
    // CAP allows no expiry; a day keeps an alert visible without keeping it forever.
    expires: new Date(expires && !Number.isNaN(Date.parse(expires)) ? expires : Date.parse(sent) + 24 * 3600e3).toISOString(),
    signal: Number.isInteger(signal) && signal >= 1 && signal <= 5 ? signal : null,
    web: tag(info, 'web'),
    areas: tags(info, 'area').map(area => ({
      description: tag(area, 'areaDesc'),
      codes: tags(area, 'geocode').filter(code => tag(code, 'valueName') === 'SAME').map(code => tag(code, 'value')),
      // CAP polygons are "lat,lon lat,lon ..." rings.
      polygons: tags(area, 'polygon').map(ring => ring.trim().split(/\s+/).map(pair => pair.split(',').map(Number))).filter(ring => ring.length >= 4 && ring.every(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon))),
    })),
  };
}

const severityRank = { Extreme: 4, Severe: 3, Moderate: 2, Minor: 1 };

// Active: Actual, not cancelled, not replaced by a later message, not expired. All-clear messages stay listed as ended.
export function activeAlerts(messages, now) {
  const replaced = new Set(messages.flatMap(message => message.references));
  return messages
    .filter(m => m.status === 'Actual' && m.msgType !== 'Cancel' && !replaced.has(m.identifier) && Date.parse(m.expires) > now)
    .map(m => ({ ...m, ended: m.responseType === 'AllClear' || m.urgency === 'Past' }))
    .sort((a, b) => a.ended - b.ended || (b.signal ?? 0) - (a.signal ?? 0) || (severityRank[b.severity] ?? 0) - (severityRank[a.severity] ?? 0) || Date.parse(b.sent) - Date.parse(a.sent));
}

// The feed lists only the latest ~50 entries, so every message seen is kept until it expires.
export function createWarningsLoader() {
  const seen = new Map();
  return async function loadWarnings(fetchText, now = Date.now()) {
    const entries = parseFeed(await fetchText(feedUrl));
    let incomplete = 0;
    const missing = entries.filter(entry => !seen.has(entry.url));
    for (let i = 0; i < missing.length; i += 6)
      await Promise.all(missing.slice(i, i + 6).map(async entry => {
        try {
          seen.set(entry.url, { ...parseCap(await fetchText(entry.url)), url: entry.url });
        } catch {
          incomplete++;
        }
      }));
    for (const [url, message] of seen) if (Date.parse(message.expires) <= now && !entries.some(entry => entry.url === url)) seen.delete(url);
    return { issuedAt: new Date(now).toISOString(), data: { alerts: activeAlerts([...seen.values()], now), incomplete } };
  };
}
