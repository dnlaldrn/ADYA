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

export function normalizeForecast(body) {
  const daily = body?.daily;
  if (!Array.isArray(daily?.time) || !daily.time.length || fields.some((field) => !Array.isArray(daily[field]) || daily[field].length !== daily.time.length))
    throw new Error("Open-Meteo forecast malformed");
  const number = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);
  return {
    timezone: body.timezone,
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
  const body = JSON.parse(await fetchText(`https://api.open-meteo.com/v1/forecast?latitude=${lat2}&longitude=${lon2}&daily=${fields.join(",")}&timezone=Asia%2FManila&forecast_days=${forecastDays}`));
  // Open-Meteo publishes no model run time, so the retrieval time is the issue time shown.
  return { issuedAt: new Date(now).toISOString(), data: { ...normalizeForecast(body), area: { lat2, lon2 } } };
}
