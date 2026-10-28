import { matchAlerts } from '../../shared/warnings-match.mjs';
import { localDate, dayLabel, weatherQuestion, askedDay, weatherForDay } from '../../shared/forecast-day.mjs';

// Scout's grounding. A 3B local model ignored citation and "missing is not safe" rules in testing
// (2026-10-28: it turned "warnings could not be checked" into "no official warnings"), so the
// safety-critical answers are composed here, and sources are appended by code, not by the model.

const manila = (iso, language = 'en') =>
  new Date(iso).toLocaleString(language === 'fil' ? 'fil-PH' : 'en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const statusTag = envelope => (envelope?.status === 'stale' ? 'STALE (older than expected; say so). ' : '');
const unavailable = what => `UNAVAILABLE: ${what} could not be checked right now. Say so; do not guess.`;
const usable = envelope => envelope && envelope.status !== 'unavailable';

const say = {
  en: {
    alert: a => `${a.signal ? `Signal No. ${a.signal} ` : ''}${a.event} for ${a.areas.map(x => x.description).filter(Boolean).slice(0, 6).join(', ')} until ${manila(a.expires)}`,
    checked: e => `(PAGASA, checked ${manila(e.issuedAt)})`,
    stale: e => `My last successful PAGASA check was ${manila(e.issuedAt)}, so this may be out of date. `,
    yours: (list, e) => `PAGASA has ${list} in effect for your area ${say.en.checked(e)}.`,
    none: e => `No PAGASA public alert lists your area right now ${say.en.checked(e)}. That doesn't mean there's no hazard: other advisories may not be in this feed, so follow PAGASA and local officials.`,
    check: list => ` PAGASA also has ${list}, but I couldn't confirm your province.`,
    down: "I couldn't check PAGASA warnings right now, so I can't tell you whether any are in effect. Follow PAGASA and local radio.",
    noArea: (n, e) => `There ${n === 1 ? 'is 1 active PAGASA alert' : `are ${n} active PAGASA alerts`} in the Philippines ${say.en.checked(e)}, but I don't know your location, so I can't tell which apply to you.`,
    safety: "I can't tell you whether it's safe. Follow your barangay or LGU, and PAGASA. ",
    forecast: e => (usable(e) ? `Open-Meteo forecast, retrieved ${manila(e.issuedAt)}${e.status === 'stale' ? ' (may be out of date)' : ''}` : 'Open-Meteo forecast (could not be checked)'),
    rainfall: e => (usable(e) ? `NASA IMERG satellite estimate for the 30 minutes from ${manila(e.data.times.at(-1))}, about 5–6 hours ago${e.status === 'stale' ? ' (may be out of date)' : ''}` : 'NASA IMERG satellite rainfall (could not be checked)'),
    clouds: e => (usable(e) ? `NASA GIBS Himawari imagery, newest ${manila(e.data.times.at(-1))}` : 'NASA GIBS satellite clouds (could not be checked)'),
    source: 'Source',
  },
  fil: {
    alert: a => `${a.signal ? `Signal No. ${a.signal} ` : ''}${a.event} para sa ${a.areas.map(x => x.description).filter(Boolean).slice(0, 6).join(', ')} hanggang ${manila(a.expires, 'fil')}`,
    checked: e => `(PAGASA, nasuri ${manila(e.issuedAt, 'fil')})`,
    stale: e => `Ang huling matagumpay kong pagsuri sa PAGASA ay ${manila(e.issuedAt, 'fil')}, kaya maaaring luma na ito. `,
    yours: (list, e) => `May ${list} ang PAGASA para sa iyong lugar ${say.fil.checked(e)}.`,
    none: e => `Walang pampublikong alerto ng PAGASA na naglilista ng iyong lugar ngayon ${say.fil.checked(e)}. Hindi ibig sabihin na walang panganib: maaaring wala sa feed na ito ang ibang advisory, kaya sundin ang PAGASA at lokal na opisyal.`,
    check: list => ` May ${list} din ang PAGASA, pero hindi ko makumpirma ang iyong probinsya.`,
    down: 'Hindi ko masuri ang mga babala ng PAGASA ngayon, kaya hindi ko masabi kung may umiiral. Sundin ang PAGASA at lokal na radyo.',
    noArea: (n, e) => `May ${n} aktibong alerto ng PAGASA sa Pilipinas ${say.fil.checked(e)}, pero hindi ko alam ang iyong lokasyon kaya hindi ko masabi kung alin ang para sa iyo.`,
    safety: 'Hindi ko masasabi kung ligtas. Sundin ang iyong barangay o LGU, at ang PAGASA. ',
    forecast: e => (usable(e) ? `Open-Meteo forecast, nakuha ${manila(e.issuedAt, 'fil')}${e.status === 'stale' ? ' (maaaring luma na)' : ''}` : 'Open-Meteo forecast (hindi masuri)'),
    rainfall: e => (usable(e) ? `tantiya ng NASA IMERG satellite para sa 30 minuto mula ${manila(e.data.times.at(-1), 'fil')}, mga 5–6 na oras na ang nakalipas${e.status === 'stale' ? ' (maaaring luma na)' : ''}` : 'NASA IMERG satellite na ulan (hindi masuri)'),
    clouds: e => (usable(e) ? `NASA GIBS Himawari, pinakabago ${manila(e.data.times.at(-1), 'fil')}` : 'NASA GIBS na ulap (hindi masuri)'),
    source: 'Pinagmulan',
  },
};

function warningAnswer(feeds, language) {
  const t = say[language] ?? say.en, envelope = feeds.warnings;
  if (!usable(envelope)) return t.down;
  const { yours, check, elsewhere } = feeds.groups;
  const prefix = envelope.status === 'stale' ? t.stale(envelope) : '';
  if (!feeds.area) return prefix + t.noArea(yours.length + check.length + elsewhere.length, envelope);
  const list = alerts => alerts.slice(0, 3).map(t.alert).join('; ');
  return prefix + (yours.length ? t.yours(list(yours), envelope) : t.none(envelope)) + (check.length ? t.check(list(check)) : '');
}

const intents = {
  safety: /\b(safe|safety|evacuat\w*)\b|ligtas|lumikas/i,
  warnings: /warning|signal|typhoon|storm|alert|advisor|bagyo|babala|unos|pagasa/i,
  rain: weatherQuestion,
  rainNow: /raining|right now|currently|now|ngayon|umuulan/i,
  clouds: /cloud|ulap|satellite/i,
};

// Answers that must not depend on the model: warnings and safety questions.
export function answerDirectly(message, feeds, language = 'en') {
  const t = say[language] ?? say.en;
  if (intents.safety.test(message)) return t.safety + warningAnswer(feeds, language);
  if (intents.warnings.test(message)) return warningAnswer(feeds, language);
  return null;
}

// Model answers get their sources appended by code; a model answer that claims safety or
// "no warnings" is replaced by the composed warnings answer.
export function finishModelAnswer(text, message, feeds, language = 'en') {
  const t = say[language] ?? say.en;
  if (/\bsafe\b|\bligtas\b|no (official |active )?(warnings?|alerts?)\b|walang (babala|alerto)/i.test(text)) return warningAnswer(feeds, language);
  const sources = [
    ...(feeds.area && intents.rain.test(message) ? [t.forecast(feeds.forecast)] : []),
    ...(feeds.area && (intents.rainNow.test(message) || /rainfall/i.test(message)) ? [t.rainfall(feeds.rainfall)] : []),
    ...(intents.clouds.test(message) ? [t.clouds(feeds.satellite)] : []),
  ];
  return sources.length ? `${text.trim()}\n\n${t.source}: ${sources.join('; ')}.` : text.trim();
}

function warningsLine(feeds) {
  const envelope = feeds.warnings;
  const head = `Official warnings (PAGASA-DOST public alerts feed, last checked ${envelope?.issuedAt ? manila(envelope.issuedAt) : 'never'}): `;
  if (!usable(envelope)) return head + unavailable('PAGASA warnings') + ' Tell the user to follow PAGASA and local officials.';
  const { yours, check, elsewhere } = feeds.groups;
  const describe = alert => `${alert.signal ? `Signal No. ${alert.signal} ` : ''}${alert.event} for ${alert.areas.map(a => a.description).filter(Boolean).slice(0, 6).join(', ')} (issued ${manila(alert.sent)}, until ${manila(alert.expires)})`;
  const lines = [statusTag(envelope)];
  if (!feeds.area) {
    const active = [...yours, ...check, ...elsewhere];
    lines.push(`${active.length} active PAGASA alert(s) in the Philippines${active.length ? ': ' + active.slice(0, 5).map(describe).join('; ') : ''}. The user's location is unknown, so none can be matched to them.`);
  } else {
    lines.push(yours.length ? `For the user's area: ${yours.slice(0, 5).map(describe).join('; ')}.` : "No PAGASA public alert lists the user's area. This does NOT mean there is no hazard: other advisories may not be in this feed. Tell the user to follow PAGASA and local officials.");
    if (check.length) lines.push(`These name Batangas, but the user's province could not be confirmed: ${check.slice(0, 3).map(describe).join('; ')}.`);
    if (elsewhere.length) lines.push(`${elsewhere.length} other active alert(s) elsewhere in the Philippines.`);
  }
  if (envelope.data.incomplete > 0) lines.push('Some PAGASA alerts could not be loaded.');
  return head + lines.join(' ').trim();
}

function rainfallLine(envelope) {
  const head = 'Observed rainfall (NASA IMERG satellite estimate';
  if (!usable(envelope)) return `${head}): ${unavailable('Satellite rainfall')}`;
  const point = envelope.data.point;
  const reading = !point ? "the reading for the user's area could not be checked"
    : point.state === 'nodata' ? "no satellite estimate exists for the user's area"
    : point.state === 'below' ? "less than 0.1 mm/h (no significant rain detected) at the user's area"
    : `${point.min}${point.max == null ? '+' : `–${point.max}`} mm/h at the user's area`;
  return `${head}, 30-minute average from ${manila(envelope.data.times.at(-1))}, about 5–6 hours behind real time): ${statusTag(envelope)}${reading}. This is observed past rain, not current rain and not a forecast.`;
}

function forecastLine(envelope, now) {
  const head = `Forecast (Open-Meteo weather models, retrieved ${envelope?.issuedAt ? manila(envelope.issuedAt) : 'never'})`;
  if (!usable(envelope)) return `${head}: ${unavailable('The forecast')}`;
  const today = localDate(now);
  // Relative labels: the small model misread bare dates ("tomorrow" became a day next week).
  const label = date => dayLabel(date, today);
  const days = envelope.data.days.filter(day => day.date >= today).map(day => {
    const v = (n, unit) => (n == null ? '?' : `${Math.round(n)}${unit}`);
    return `${label(day.date)} (${day.date}): ${day.condition}, ${v(day.tempMin, '')}–${v(day.tempMax, '°C')}, rain ${v(day.rainMm, ' mm')}${day.rainChance == null ? '' : ` (${day.rainChance}% chance)`}, wind up to ${v(day.windMax, ' km/h')}`;
  });
  return `${head}: ${statusTag(envelope)}This is a model forecast, not an official warning. Today is ${today}.\n${days.map(d => `  - ${d}`).join('\n')}`;
}

function cloudsLine(envelope) {
  if (!usable(envelope)) return `Satellite clouds (NASA GIBS Himawari): ${unavailable('Cloud imagery')}`;
  return `Satellite clouds (NASA GIBS Himawari infrared imagery, newest image ${manila(envelope.data.times.at(-1))}): ${statusTag(envelope)}images only; you cannot see them, so do not describe the clouds.`;
}

// Fetches every feed once (shared server cache) and matches warnings with the browser's rule.
export async function loadScoutFeeds(live, { area, batangas = null }, now = Date.now()) {
  const settle = promise => promise.catch(() => null);
  const [warnings, forecast, rainfall, satellite] = await Promise.all([
    settle(live.warnings()),
    area ? settle(live.forecast(area)) : null,
    area ? settle(live.rainfall(area)) : null,
    settle(live.satellite()),
  ]);
  const active = usable(warnings) ? warnings.data.alerts.filter(alert => !alert.ended && Date.parse(alert.expires) > now) : [];
  return { area, warnings, forecast, rainfall, satellite, groups: matchAlerts(active, { area, batangas }) };
}

// Everything Scout may state about current conditions, each line with its source, time and status.
export function liveContextText(feeds, now = Date.now()) {
  return [
    'LIVE DATA (times are Philippine time):',
    `- ${warningsLine(feeds)}`,
    ...(feeds.area ? [`- ${rainfallLine(feeds.rainfall)}`, `- ${forecastLine(feeds.forecast, now)}`] : ['- Forecast and rainfall: the user has not selected a location.']),
    `- ${cloudsLine(feeds.satellite)}`,
  ].join('\n');
}

export async function buildLiveContext(live, options, now = Date.now()) {
  return liveContextText(await loadScoutFeeds(live, options, now), now);
}

// The forecast day Scout dresses for: the asked day, or today for a weather question naming none.
export function chatWeather(message, feeds, language = 'en', now = Date.now()) {
  if (!weatherQuestion.test(message)) return undefined;
  const today = localDate(now);
  const date = askedDay(message, today) ?? today;
  if (date < today) return undefined;
  return weatherForDay(feeds.forecast, date, now, language) ?? undefined;
}
