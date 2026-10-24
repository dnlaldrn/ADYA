export async function fetchLocationSuggestions(query, { signal } = {}) {
  const url = new URL(
    import.meta.env.VITE_LOCATION_SUGGESTIONS_URL ||
      "https://photon.komoot.io/api/",
    window.location.origin,
  );
  url.search = new URLSearchParams({
    q: query,
    limit: "5",
    lang: "en",
    countrycode: "PH",
  });
  const response = await fetch(url, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Suggestions unavailable");
  const data = await response.json();
  if (!Array.isArray(data.features)) throw new Error("Invalid suggestions");
  const seen = new Set();
  return data.features
    .flatMap((feature) => {
      const point = feature.geometry?.coordinates,
        fields = feature.properties;
      if (
        feature.geometry?.type !== "Point" ||
        !Array.isArray(point) ||
        !Number.isFinite(point[0]) ||
        !Number.isFinite(point[1]) ||
        Math.abs(point[0]) > 180 ||
        Math.abs(point[1]) > 90 ||
        fields?.countrycode?.toUpperCase() !== "PH"
      )
        return [];
      const street = [fields.housenumber, fields.street]
        .filter(Boolean)
        .join(" ");
      const parts = [
        fields.name,
        street,
        fields.district,
        fields.city,
        fields.county,
        fields.state,
        fields.country,
      ].filter((value) => typeof value === "string" && value.trim());
      const label = [...new Set(parts)].join(", ");
      if (!label || parts.length < 2) return [];
      const place = { lon: point[0], lat: point[1], label };
      const key = `${place.lat}:${place.lon}:${place.label}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [place];
    })
    .slice(0, 5);
}
