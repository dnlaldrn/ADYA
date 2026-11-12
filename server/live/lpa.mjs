export const weatherUrl = 'https://www.pagasa.dost.gov.ph/weather';

const decode = text =>
  text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const text = html => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

export function parseSynopsis(html) {
  const issued = /Issued at:\s*(\d{1,2}):(\d{2})\s*([AP]M),?\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i.exec(html);
  const month = months.indexOf(issued?.[5].toLowerCase());
  if (!issued || month < 0) throw new Error('PAGASA "Issued at" label missing');
  const [, h, min, ampm, day, , year] = issued;
  // Asia/Manila is UTC+8 with no DST.
  const issuedAt = new Date(Date.UTC(+year, month, +day, (+h % 12) + (ampm.toUpperCase() === 'PM' ? 12 : 0) - 8, +min)).toISOString();
  const body = /<div class="panel-heading">\s*Synopsis\s*<\/div>\s*<div class="panel-body">([\s\S]*?)<\/div>/i.exec(html)?.[1];
  if (body && /<div/i.test(body)) throw new Error('PAGASA synopsis has a nested div'); // lazy capture would truncate it
  const synopsis = body && text(body);
  if (!synopsis) throw new Error('PAGASA synopsis missing');
  return { issuedAt, synopsis, lpas: findLpas(synopsis) };
}

// Checked against every archived synopsis 2022–2026 (tests/live/lpa.test.mjs).
// shortcut: none of those synopses ever put an LPA "outside PAR", so the outside rules rest on hand-written probes; add a real fixture if PAGASA starts using that wording.
const mentionsLpa = s => /\b(low pressure areas?|LPAs?)\b/i.test(s);
// "over/near/off <place>" is a position too ("LPA over the coastal waters of Hinatuan"), unless the sentence is about effects ("bring rains over Mindanao").
const isPosition = s =>
  mentionsLpa(s) &&
  (/\b(estimated|located|last tracked|km)\b/i.test(s) || (/\b(over|near|off)\b/i.test(s) && !/\b(bring|brings|affect\w*)\b/i.test(s))) &&
  !/\btrough of (the )?(LPA|low pressure area)/i.test(s) &&
  !/\b(developed into|intensified into|became)\s+(an?\s+)?tropical\s+(depression|storm)/i.test(s);
const outside = s => /outside\s+(the\s+)?(PAR|Philippine Area of Responsibility)/i.test(s);
const plural = { two: 2, three: 3, 2: 2, 3: 3 };

function findLpas(synopsis) {
  // Don't split after common PH abbreviations ("Gen. Santos", "Sta. Ana", "Mt. Apo").
  const sentences = synopsis.split(/(?<=\.)(?<!\b(?:Gen|Sta|Sto|Mt|St|Pres)\.)\s+/i);
  return sentences.flatMap((s, i) => {
    if (!isPosition(s)) return [];
    const next = sentences[i + 1] ?? '';
    // The next sentence's "outside PAR" applies only when it refers back to this LPA ("It is outside PAR"), not to another system.
    const insidePar = !(outside(s) || (/^(it|this)\b/i.test(next) && outside(next)));
    const n = plural[/\b(two|three|2|3)\s+(LPAs|low pressure areas)\b/i.exec(s)?.[1].toLowerCase()] ?? 1;
    return Array.from({ length: n }, () => ({ text: s, insidePar }));
  });
}

export const insideCount = parsed => parsed.lpas.filter(lpa => lpa.insidePar).length;

// Alert once per newer issue that has more LPAs inside PAR than the previous issue.
// issuedAt is a UTC ISO string, so string order is time order; an older (stale) bulletin never alerts.
export const isNewer = (previous, current) => previous === null || current.issuedAt > previous.issuedAt;
export const shouldAlert = (previous, current) =>
  previous !== null && isNewer(previous, current) && current.insideCount > previous.insideCount;
