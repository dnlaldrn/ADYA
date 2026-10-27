function normalizePlace(value) {
  return typeof value === "string"
    ? value
        .toLowerCase()
        .replace(/\bsta\.?\s/g, "santa ")
        .replace(/\bsto\.?\s/g, "santo ")
        .replace(/\b(city of|municipality of|province of|city|province)\b/g, "")
        .replace(/[^a-z]/g, "")
    : "";
}

export function resolveHotlineArea(fields, municipalities) {
  const philippines =
    typeof fields?.countrycode === "string" &&
    fields.countrycode.toUpperCase() === "PH";
  const batangas =
    philippines &&
    [fields.state, fields.county].some(
      (value) => normalizePlace(value) === "batangas",
    );
  const isTownOrCity =
    fields?.osm_key === "place" && ["town", "city"].includes(fields.osm_value);
  const municipalityNames = [
    fields?.city,
    ...(isTownOrCity ? [fields.name] : []),
  ];
  const municipality = batangas
    ? municipalityNames
        .map((name) =>
          municipalities.find(
            (item) => normalizePlace(item.name) === normalizePlace(name),
          ),
        )
        .find(Boolean)
    : null;
  return { philippines, batangas, municipalityId: municipality?.id ?? null };
}

// Reverse lookup (Photon) used for both hotlines and the Batangas warning match.
export async function reverseArea({ lat, lon, signal }, municipalities = []) {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  )
    throw new Error("Invalid coordinates");
  const url = new URL(
    import.meta.env.VITE_LOCATION_REVERSE_URL ||
      "https://photon.komoot.io/reverse",
    window.location.origin,
  );
  url.search = new URLSearchParams({
    lat,
    lon,
    limit: "1",
    radius: "1",
    lang: "en",
  });
  const response = await fetch(url, {
    signal: AbortSignal.any(
      [signal, AbortSignal.timeout(12000)].filter(Boolean),
    ),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Location lookup unavailable");
  const data = await response.json();
  if (
    !Array.isArray(data.features) ||
    !data.features[0]?.properties?.countrycode
  )
    throw new Error("Location not found");
  return resolveHotlineArea(data.features[0].properties, municipalities);
}

export function selectHotlines(directory, area, query = "") {
  const rank = (hotline) =>
    hotline.scope === "national"
      ? 3
      : hotline.scope === "province"
        ? 2
        : hotline.municipalityId === area.municipalityId
          ? 0
          : 1;
  const search = query.trim().toLowerCase();
  const digits = search.replace(/\D/g, "");
  return directory.hotlines
    .filter((hotline) => {
      if (!area.philippines) return false;
      if (
        hotline.scope !== "national" &&
        (!area.batangas ||
          (hotline.scope === "municipality" &&
            hotline.municipalityId !== area.municipalityId &&
            !hotline.listedForMunicipalityIds?.includes(area.municipalityId)))
      )
        return false;
      const municipality =
        directory.municipalities.find(
          (item) => item.id === hotline.municipalityId,
        )?.name ?? "";
      const text =
        `${hotline.name} ${hotline.agency} ${municipality}`.toLowerCase();
      const phoneQuery = digits && /^[\d\s+().-]+$/.test(search);
      return (
        !search ||
        text.includes(search) ||
        (phoneQuery &&
          hotline.phones.some((phone) =>
            [
              phone.number,
              phone.sourceNumber,
              `0${phone.number.replace(/^\+63/, "")}`,
            ].some((value) => value.replace(/\D/g, "").includes(digits)),
          ))
      );
    })
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
