export const WEATHER_CODES = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  99: "Thunderstorm with heavy hail",
};

// Scout's outfit by rain intensity; unknown codes get the plain duck.
const DUCK_WEATHER = {
  clear: [0, 1, 2, 3, 45, 48],
  drizzle: [51, 53, 55, 61, 80],
  heavyRain: [63, 65, 81, 82],
  thunderstorm: [95, 96, 99],
};
export function duckWeather(code) {
  return Object.keys(DUCK_WEATHER).find((group) => DUCK_WEATHER[group].includes(code)) ?? null;
}

export const forecastFeed = {
  feed: "forecast",
  kind: "forecast",
  source: {
    agency: "Open-Meteo",
    dataset: "Open-Meteo 14-day forecast (best-match weather models)",
    url: "https://open-meteo.com/",
    license: "CC BY 4.0; free tier for non-commercial use",
  },
};
export const forecastFreshness = { cadenceMs: 3600e3, staleMs: 3 * 3600e3, unavailableMs: 12 * 3600e3 };
export const forecastDays = 14;

// About 1 km; the only precision that reaches the cache key, the provider and offline storage.
export function roundPoint(lat, lon) {
  if ([lat, lon].some((value) => value == null || String(value).trim() === "")) return null;
  const latitude = Number(lat), longitude = Number(lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { lat2: Math.round(latitude * 100) / 100, lon2: Math.round(longitude * 100) / 100 };
}

const fields = ["weather_code", "temperature_2m_max", "temperature_2m_min", "precipitation_sum", "precipitation_probability_max", "wind_speed_10m_max"];
const currentFields = ["temperature_2m", "apparent_temperature", "relative_humidity_2m", "precipitation", "weather_code", "wind_speed_10m"];
const hourlyFields = ["temperature_2m", "precipitation", "precipitation_probability", "weather_code", "wind_speed_10m"];
const savedHours = 72; // Today plus two days, so a saved copy still has an hourly breakdown tomorrow.
const localTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const number = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);

// Current and hourly values are extras: a bad block is dropped and the 14-day forecast still works.
function normalizeCurrent(current) {
  if (typeof current?.time !== "string" || !localTime.test(current.time)) return null;
  return {
    time: current.time,
    condition: WEATHER_CODES[current.weather_code] ?? "Unknown",
    temp: number(current.temperature_2m),
    feelsLike: number(current.apparent_temperature),
    humidity: number(current.relative_humidity_2m),
    rainMm: number(current.precipitation),
    wind: number(current.wind_speed_10m),
  };
}
function normalizeHours(hourly) {
  if (!Array.isArray(hourly?.time) || !hourly.time.every((time) => typeof time === "string" && localTime.test(time))
    || hourlyFields.some((field) => !Array.isArray(hourly[field]) || hourly[field].length !== hourly.time.length)) return [];
  return hourly.time.slice(0, savedHours).map((time, i) => ({
    time,
    condition: WEATHER_CODES[hourly.weather_code[i]] ?? "Unknown",
    temp: number(hourly.temperature_2m[i]),
    rainMm: number(hourly.precipitation[i]),
    rainChance: number(hourly.precipitation_probability[i]),
    wind: number(hourly.wind_speed_10m[i]),
  }));
}

export function normalizeForecast(body) {
  const daily = body?.daily;
  if (!Array.isArray(daily?.time) || !daily.time.length || fields.some((field) => !Array.isArray(daily[field]) || daily[field].length !== daily.time.length))
    throw new Error("Open-Meteo forecast malformed");
  return {
    timezone: body.timezone,
    current: normalizeCurrent(body.current),
    hours: normalizeHours(body.hourly),
    days: daily.time.map((date, i) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Open-Meteo date malformed");
      return {
        date,
        condition: WEATHER_CODES[daily.weather_code[i]] ?? "Unknown",
        code: daily.weather_code[i],
        tempMax: number(daily.temperature_2m_max[i]),
        tempMin: number(daily.temperature_2m_min[i]),
        rainMm: number(daily.precipitation_sum[i]),
        rainChance: number(daily.precipitation_probability_max[i]),
        windMax: number(daily.wind_speed_10m_max[i]),
      };
    }),
  };
}

export async function loadForecast(fetchText, { lat2, lon2 }, now = Date.now()) {
  const body = JSON.parse(await fetchText(`https://api.open-meteo.com/v1/forecast?latitude=${lat2}&longitude=${lon2}&current=${currentFields.join(",")}&hourly=${hourlyFields.join(",")}&daily=${fields.join(",")}&timezone=Asia%2FManila&forecast_days=${forecastDays}`));
  // Open-Meteo publishes no model run time, so the retrieval time is the issue time shown.
  return { issuedAt: new Date(now).toISOString(), data: { ...normalizeForecast(body), area: { lat2, lon2 } } };
}
