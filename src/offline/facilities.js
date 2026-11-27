import { facilityRadiusKm } from "../resident/mapFacilities.js";

export function readSavedFacilities(bundle, { lat, lon }) {
  const saved = bundle?.facilities;
  if (
    !saved || saved.lat !== lat || saved.lon !== lon ||
    typeof saved.savedAt !== "string" || !Number.isFinite(Date.parse(saved.savedAt)) ||
    !Array.isArray(saved.items) || !saved.items.every((item) =>
      item && /^(node|way|relation)\/\d+$/.test(item.id) &&
      typeof item.name === "string" && typeof item.category === "string" &&
      ["H", "P", "F", "E", "G", "S"].includes(item.badge) &&
      Array.isArray(item.coordinates) && item.coordinates.length === 2 &&
      Number.isFinite(item.coordinates[0]) && Math.abs(item.coordinates[0]) <= 180 &&
      Number.isFinite(item.coordinates[1]) && Math.abs(item.coordinates[1]) <= 90 &&
      Number.isFinite(item.distanceKm) && item.distanceKm >= 0 && item.distanceKm <= facilityRadiusKm)
  ) return null;
  return saved.items.some((item) => item.badge === "E")
    ? { ...saved, items: saved.items.filter((item) => item.badge !== "E") }
    : saved;
}
