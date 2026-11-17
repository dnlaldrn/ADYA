import { weatherUrl, parseSynopsis, insideCount, shouldAlert, isNewer } from './lpa.mjs';

const lang = { en: 'English', fil: 'Filipino' };

function manila(issuedAt) {
  const d = new Date(issuedAt);
  const tz = { timeZone: 'Asia/Manila' };
  const time = d.toLocaleTimeString('en-US', { ...tz, hour: 'numeric', minute: '2-digit', hour12: true });
  const day = d.toLocaleDateString('en-US', { ...tz, month: 'short', day: 'numeric' });
  return `${time.replace(/\s/g, ' ')}, ${day}`;
}

export function templateBody(issuedAt, language) {
  const when = manila(issuedAt);
  return language === 'fil'
    ? `Iniulat ng PAGASA ang Low Pressure Area sa loob ng PAR (bulletin ${when}). Sundin ang PAGASA at LGU.`
    : `PAGASA reports a Low Pressure Area inside PAR (bulletin ${when}). Follow PAGASA and your LGU.`;
}

const numbers = s => (s.match(/\d[\d,.]*/g) ?? []).map(n => n.replace(/,/g, '').replace(/\.+$/, ''));

export async function composeBody(lpaText, issuedAt, language, askModel) {
  const fallback = templateBody(issuedAt, language);
  try {
    let timer;
    const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), 20000); });
    const reply = await Promise.race([
      askModel([
        { role: 'system', content: `Rewrite this PAGASA weather sentence as one short plain sentence in ${lang[language] ?? lang.en} for an email alert. Use only facts in the sentence. Do not add advice.` },
        { role: 'user', content: lpaText },
      ]),
      timeout,
    ]).finally(() => clearTimeout(timer));
    const text = String(reply ?? '').trim();
    const known = new Set(numbers(lpaText));
    if (!text || text.length > 100 || /[^\x20-\x7E]/.test(text) || /signal|safe|ligtas|https?:|www\./i.test(text) || !numbers(text).every(n => known.has(n))) return fallback;
    // The source is stated by code, not trusted to the model.
    return /PAGASA/i.test(text) ? text : `PAGASA: ${text}`;
  } catch {
    return fallback;
  }
}

const subject = { en: 'ADYA: Low Pressure Area inside PAR', fil: 'ADYA: Low Pressure Area sa loob ng PAR' };
const stop = { en: 'Stop these alerts', fil: 'Itigil ang mga alert na ito' };

async function sendWithRetry(sendEmail, ...args) {
  try { await sendEmail(...args); } catch { await sendEmail(...args); }
}

export async function runLpaCheck({ fetchText, store, askModel, sendEmail, logger, baseUrl }) {
  const none = { alerted: false, sent: 0, failed: 0 };
  let parsed, subs;
  try {
    parsed = parseSynopsis(await fetchText(weatherUrl));
    const previous = await store.getLpaState();
    const current = { issuedAt: parsed.issuedAt, insideCount: insideCount(parsed) };
    const alert = shouldAlert(previous, current);
    if (!isNewer(previous, current)) return none; // same or stale bulletin: keep state
    if (alert) subs = await store.verifiedSubscribers(); // load first: a failure here leaves state untouched for a retry
    await store.setLpaState(current); // before sending: nobody is texted twice for one bulletin
    if (!alert) return none;
  } catch {
    logger.event('lpa_check_failed');
    return none;
  }

  const inside = parsed.lpas.filter(l => l.insidePar);
  const lpaText = inside[inside.length - 1].text; // newest system is usually listed last
  const bodies = {};
  for (const language of new Set(subs.map(s => s.language)))
    bodies[language] = await composeBody(lpaText, parsed.issuedAt, language, askModel);

  const base = baseUrl.replace(/\/+$/, '');
  let sent = 0, failed = 0;
  for (let i = 0; i < subs.length; i += 10) {
    await Promise.all(subs.slice(i, i + 10).map(async s => {
      try {
        await sendWithRetry(sendEmail, s.email, subject[s.language], `${bodies[s.language]}\n\n${stop[s.language]}: ${base}/api/u/${s.unsubscribeToken}`);
        sent++;
      } catch {
        failed++;
        logger.event('email_send_failed');
      }
    }));
  }
  logger.event('lpa_alert_sent');
  return { alerted: true, sent, failed };
}

export function startLpaAlerts(deps, intervalMs = 30 * 60e3) {
  const tick = () => runLpaCheck(deps).catch(() => deps.logger.event('lpa_check_failed'));
  tick();
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
