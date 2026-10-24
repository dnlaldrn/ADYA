const amenities = {
  hospital: ["Hospital", "H"],
  clinic: ["Clinic", "H"],
  doctors: ["Health center", "H"],
  police: ["Police station", "P"],
  fire_station: ["Fire station", "F"],
  school: ["School", "S"],
  townhall: ["Local government office", "G"],
};

export const facilityRadiusKm = 2;

export function facilityQuery({ lat, lon }) {
  const angularRadius = facilityRadiusKm / 6371.0088;
  const latitudeSpan = (angularRadius * 180) / Math.PI;
  const reachesPole = Math.abs(lat) + latitudeSpan >= 90;
  const longitudeSpan =
    (Math.asin(
      Math.min(1, Math.sin(angularRadius) / Math.cos((lat * Math.PI) / 180)),
    ) *
      180) /
    Math.PI;
  const west = reachesPole ? -180 : ((lon - longitudeSpan + 540) % 360) - 180;
  const east = reachesPole ? 180 : ((lon + longitudeSpan + 540) % 360) - 180;
  // Filter names locally; server-side name regexes can time out even in a small area.
  return `[out:json][timeout:10][maxsize:33554432][bbox:${Math.max(-90, lat - latitudeSpan)},${west},${Math.min(90, lat + latitudeSpan)},${east}];(
    nwr[amenity~"^(hospital|clinic|doctors|police|fire_station|school|townhall|shelter)$"];
    nwr[emergency=assembly_point];
    nwr["emergency:social_facility"=shelter];
    nwr[social_facility=shelter];
  );out center tags;`;
}

export function readFacilities(data, location) {
  if (!Array.isArray(data?.elements) || data.remark)
    throw new Error("Incomplete facility response");
  return data.elements.flatMap((element) => {
    const point = element.center ?? element,
      tags = element.tags ?? {};
    if (
      !Number.isFinite(point.lon) ||
      !Number.isFinite(point.lat) ||
      Math.abs(point.lon) > 180 ||
      Math.abs(point.lat) > 90
    )
      return [];
    const radians = Math.PI / 180;
    const distance =
      2 *
      6371.0088 *
      Math.asin(
        Math.sqrt(
          Math.min(
            1,
            Math.sin(((point.lat - location.lat) * radians) / 2) ** 2 +
              Math.cos(location.lat * radians) *
                Math.cos(point.lat * radians) *
                Math.sin(((point.lon - location.lon) * radians) / 2) ** 2,
          ),
        ),
      );
    if (distance > facilityRadiusKm) return [];
    let type = amenities[tags.amenity];
    if (
      tags.amenity === "school" &&
      ["government", "public"].includes(tags["operator:type"])
    )
      type = ["Public school", "S"];
    if (tags.social_facility === "shelter") type = ["Shelter", "E"];
    if (tags.emergency === "assembly_point") type = ["Assembly point", "E"];
    if (
      tags["emergency:social_facility"] === "shelter" ||
      /evacuation (cent(er|re)|shelter)/i.test(tags.name ?? "")
    )
      type = ["Evacuation shelter", "E"];
    if (
      !type ||
      !["node", "way", "relation"].includes(element.type) ||
      !Number.isSafeInteger(element.id)
    )
      return [];
    return [
      {
        id: `${element.type}/${element.id}`,
        category: type[0],
        badge: type[1],
        name: tags.name || tags["name:en"] || type[0],
        coordinates: [point.lon, point.lat],
        distanceKm: distance,
      },
    ];
  });
}
