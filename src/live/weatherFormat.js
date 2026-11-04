const fil = {
  "Clear sky": "Maaliwalas",
  "Mainly clear": "Halos maaliwalas",
  "Partly cloudy": "Bahagyang maulap",
  Overcast: "Makulimlim",
  Fog: "Hamog",
  "Rime fog": "Makapal na hamog",
  "Light drizzle": "Mahinang ambon",
  "Moderate drizzle": "Katamtamang ambon",
  "Dense drizzle": "Makapal na ambon",
  "Slight rain": "Mahinang ulan",
  "Moderate rain": "Katamtamang ulan",
  "Heavy rain": "Malakas na ulan",
  "Slight rain showers": "Mahinang pag-ulan",
  "Moderate rain showers": "Katamtamang pag-ulan",
  "Violent rain showers": "Napakalakas na pag-ulan",
  Thunderstorm: "Bagyong may kulog",
  "Thunderstorm with slight hail": "Bagyong may kulog at kaunting yelo",
  "Thunderstorm with heavy hail": "Bagyong may kulog at maraming yelo",
  Unknown: "Hindi alam",
};
export const conditionLabel = (condition, language) =>
  language === "fil" ? (fil[condition] ?? condition) : condition;
export const stamp = (iso, language) =>
  new Date(iso).toLocaleString(language === "fil" ? "fil-PH" : "en-PH", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export const value = (number, unit) =>
  number == null ? "–" : `${Math.round(number)}${unit}`;
