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

const nationalOnly = { philippines: true, batangas: false, municipalityId: null };
const contactWords =
  /hotline|telepono|phone|contact|kontak|\bcall\b|tawag|numero|911|mdrrmo|drrmo|ambulan/i;
const serviceWords =
  /police|pulis|fire|bumbero|rescue|saklolo|hospital|ospital|emergency|disaster|sakuna/i;
const topics = [
  { id: "police", test: /police|pulis|pnp/i, keep: (h) => h.contactType === "police-station" },
  { id: "fire", test: /fire|sunog|bumbero|bfp/i, keep: (h) => h.contactType === "fire-station" },
  { id: "medical", test: /ambulan|medical|medikal|hospital|ospital|health|kalusugan/i, keep: (h) => h.categories.includes("medical-help") },
  { id: "evacuation", test: /evacuat|lumikas|paglikas/i, keep: (h) => h.categories.includes("evacuation-assistance") },
  { id: "disaster", test: /mdrrmo|drrmo|disaster|sakuna|rescue|saklolo/i, keep: (h) => h.categories.includes("disaster-response") || h.categories.includes("emergency-rescue") },
];
const say = {
  en: {
    country: "the Philippines",
    title: (place) => `Hotlines for ${place}:`,
    none: (topic, place) => `No ${topic} contact is listed for ${place}. Other hotlines:`,
    topics: { police: "police", fire: "fire", medical: "medical", evacuation: "evacuation", disaster: "disaster response" },
    note: (date) =>
      `Numbers from official listings saved in ADYA (checked ${date}); not every number has been confirmed with the agency. For life-threatening emergencies call 911.`,
  },
  fil: {
    country: "Pilipinas",
    title: (place) => `Mga hotline para sa ${place}:`,
    none: (topic, place) => `Walang nakalistang kontak ng ${topic} para sa ${place}. Iba pang hotline:`,
    topics: { police: "pulis", fire: "bumbero", medical: "medikal", evacuation: "paglikas", disaster: "pagtugon sa sakuna" },
    note: (date) =>
      `Mga numero mula sa opisyal na listahang naka-save sa ADYA (sinuri ${date}); hindi lahat nakumpirma sa ahensya. Sa emergency na banta sa buhay, tumawag sa 911.`,
  },
};
// Words only, with Sta./Sto. spelled out, so "Sto. Tomas" meets "Santo Tomas City".
const words = (value) =>
  ` ${value.toLowerCase().replace(/\bsta\.?\s/g, "santa ").replace(/\bsto\.?\s/g, "santo ").replace(/[^a-z]+/g, " ").trim()} `;
function townIn(message, municipalities) {
  const text = words(message);
  return municipalities.find((m) => {
    const name = words(m.name).replace(/ city $/, " ");
    // "Batangas" alone means the province; the city must be named in full.
    return text.includes(name === " batangas " ? " batangas city " : name);
  });
}

// Scout's hotline answer, built by code from the bundled directory so a number never comes from a model.
export function hotlineReply(message, directory, area, language = "en") {
  if (!contactWords.test(message) && !(/\bnumbers?\b/i.test(message) && serviceWords.test(message)))
    return null;
  const t = say[language] ?? say.en;
  const town = townIn(message, directory.municipalities);
  const where = town
    ? { philippines: true, batangas: true, municipalityId: town.id }
    : area?.batangas
      ? area
      : /\bbatangas\b/i.test(message)
        ? { philippines: true, batangas: true, municipalityId: null }
        : nationalOnly;
  const municipality = directory.municipalities.find((m) => m.id === where.municipalityId);
  const place = municipality ? `${municipality.name}, Batangas` : where.batangas ? "Batangas" : t.country;
  const all = selectHotlines(directory, where);
  const topic = topics.find((item) => item.test.test(message));
  const matching = topic ? all.filter(topic.keep) : all;
  return {
    text: topic && !matching.length ? t.none(t.topics[topic.id], place) : t.title(place),
    hotlines: (matching.length ? matching : all).slice(0, 5),
    note: t.note(directory.sourceCheckedOn),
  };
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
