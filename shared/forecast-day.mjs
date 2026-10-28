import { duckWeather } from "../server/live/forecast.mjs";

export function localDate(now, timeZone = "Asia/Manila") {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
}

const noon = (date) => Date.parse(`${date}T12:00:00+08:00`);
const addDays = (date, days) => new Date(noon(date) + days * 864e5).toISOString().slice(0, 10);

export function dayLabel(date, today, language = "en") {
  const fil = language === "fil";
  if (date === today) return fil ? "Ngayon" : "Today";
  if (date === addDays(today, 1)) return fil ? "Bukas" : "Tomorrow";
  return new Date(noon(date)).toLocaleDateString(fil ? "fil-PH" : "en-PH", { weekday: "long", timeZone: "Asia/Manila" });
}

// The duck's outfit for one forecast day; null when that day is not in a usable forecast.
export function weatherForDay(envelope, date, now, language = "en") {
  if (!date || !envelope || envelope.status === "unavailable") return null;
  const day = envelope.data?.days?.find((d) => d.date === date);
  if (!day) return null;
  return { date, label: dayLabel(date, localDate(now), language), group: duckWeather(day.code) };
}

// Scout's weather intent (rain, forecast, temperature, wind) in English and Filipino.
export const weatherQuestion = /rain|ulan|umuulan|forecast|tom+or+ow|\btmrw?\b|makalawa|bukas|week|linggo|wh?eather|panahon|temperat|hot|init|cold|lamig|wind|hangin|humid/i;

// Sunday first, matching getUTCDay(). "Linggo" is handled apart: it also means "week".
const WEEKDAYS = [
  null,
  /\bmonday\b|\blunes\b/i,
  /\btuesday\b|\bmartes\b/i,
  /\bwednesday\b|\bmiyerkule?s\b|\bmiyerkoles\b/i,
  /\bthursday\b|\bhuwebes\b/i,
  /\bfriday\b|\bbiyernes\b/i,
  /\bsaturday\b|\bsabado\b/i,
];
const sunday = (message) => /\bsunday\b|\bsa linggo\b/i.test(message) || /.\bLinggo\b/.test(message);

// Rejects dates that Date rolls over, like 2026-02-30.
const realDate = (iso) => !Number.isNaN(noon(iso)) && addDays(iso, 0) === iso;

// English and Filipino month names or abbreviations, January first.
const MONTHS = [/^(jan|ene)/, /^(feb|peb)/, /^mar/, /^(apr|abr)/, /^may/, /^(jun|hun)/, /^(jul|hul)/, /^(aug|ago)/, /^(sep|set)/, /^(oct|okt)/, /^(nov|nob)/, /^(dec|dis)/];

// "October 29", "Okt 29", "Nov. 3": this year, or next year when the month has already passed.
function monthDay(message, today) {
  const match = message.match(/\b([a-z]{3,9})\.?\s+(\d{1,2})\b/i);
  if (!match) return null;
  const month = MONTHS.findIndex((pattern) => pattern.test(match[1].toLowerCase())) + 1;
  if (!month) return null;
  const [year, thisMonth] = today.split("-").map(Number);
  const pad = (n) => String(n).padStart(2, "0");
  const iso = `${month < thisMonth ? year + 1 : year}-${pad(month)}-${pad(Number(match[2]))}`;
  return realDate(iso) ? iso : null;
}

// The forecast day a question names, decided by code because the small model misreads days.
export function askedDay(message, today) {
  const iso = message.match(/\b(\d{4}-\d{2}-\d{2})\b/)?.[1];
  if (iso && realDate(iso)) return iso;
  const named = monthDay(message, today);
  if (named) return named;
  if (/\bday after tom+or+ow|\bmakalawa\b/i.test(message)) return addDays(today, 2);
  // Misspellings too: the model understands "tommorow", so the duck must as well.
  if (/\btom+or+ow|\btmrw?\b|\bbukas\b/i.test(message)) return addDays(today, 1);
  // Weekdays before "ngayon": "ngayong Biyernes" means this Friday.
  for (let offset = 0; offset < 7; offset++) {
    const date = addDays(today, offset);
    const weekday = new Date(noon(date)).getUTCDay();
    if (weekday === 0 ? sunday(message) : WEEKDAYS[weekday].test(message)) return date;
  }
  if (/\btoday|\bngayon/i.test(message)) return today;
  return null;
}
