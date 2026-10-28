import { remainingForecastDays } from "../offline/bundle.js";
import {
  askedDay,
  localDate,
  weatherForDay,
  weatherQuestion,
} from "../../shared/forecast-day.mjs";

const text = {
  en: {
    locale: "en-PH",
    none: "I have no saved forecast. Connect once to save this area for offline use.",
    other:
      "Offline I can only answer from the saved forecast. Ask about today, tomorrow or a day this week.",
    expired: "Forecast expired. Connect to get a new one.",
    range: (from, to) =>
      `My saved forecast covers ${from} – ${to}. Ask about a day in that range.`,
    chance: (n) => `${n}% chance of rain`,
    mm: (n) => `about ${n} mm`,
    saved: (place, at) =>
      `Saved forecast for ${place}, retrieved ${at} — may be out of date. A forecast, not an official warning.`,
  },
  fil: {
    locale: "fil-PH",
    none: "Wala akong naka-save na forecast. Kumonekta minsan para ma-save ang lugar na ito.",
    other:
      "Offline, sa naka-save na forecast lang ako makakasagot. Magtanong tungkol sa ngayon, bukas o isang araw ngayong linggo.",
    expired: "Lipas na ang forecast. Kumonekta para makakuha ng bago.",
    range: (from, to) =>
      `Ang naka-save kong forecast ay mula ${from} – ${to}. Magtanong tungkol sa araw sa saklaw na iyon.`,
    chance: (n) => `${n}% tsansa ng ulan`,
    mm: (n) => `mga ${n} mm`,
    saved: (place, at) =>
      `Naka-save na forecast para sa ${place}, nakuha ${at} — maaaring luma na. Forecast ito, hindi opisyal na babala.`,
  },
};

// Scout's offline answer, built by code from the saved 14-day forecast (no model offline).
export function offlineForecastReply(message, bundle, now, language = "en") {
  const t = text[language] ?? text.en;
  const forecast = bundle?.feeds?.forecast;
  if (!forecast?.data?.days) return { text: t.none };
  if (!weatherQuestion.test(message)) return { text: t.other };
  const days = remainingForecastDays(forecast, now);
  if (!days.length) return { text: t.expired };
  const monthDay = (date) =>
    new Date(`${date}T12:00:00+08:00`).toLocaleDateString(t.locale, {
      month: "short",
      day: "numeric",
      timeZone: "Asia/Manila",
    });
  const today = localDate(now);
  const date = askedDay(message, today) ?? today;
  const day = days.find((d) => d.date === date);
  if (!day)
    return { text: t.range(monthDay(days[0].date), monthDay(days.at(-1).date)) };
  const weather = weatherForDay(forecast, date, now, language);
  const round = (n) => Math.round(n);
  const facts = [
    day.condition,
    day.tempMin != null && day.tempMax != null
      ? `${round(day.tempMin)}–${round(day.tempMax)} °C`
      : null,
    day.rainChance != null ? t.chance(day.rainChance) : null,
    day.rainMm != null ? t.mm(round(day.rainMm)) : null,
  ].filter(Boolean);
  const retrieved = new Date(forecast.issuedAt).toLocaleString(t.locale, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Manila",
  });
  return {
    text: `${weather.label} (${monthDay(date)}): ${facts.join(", ")}. ${t.saved(bundle.area?.placeName ?? "your area", retrieved)}`,
    weather,
  };
}
