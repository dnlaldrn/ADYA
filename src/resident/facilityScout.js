import { facilityRadiusKm } from "./mapFacilities.js";

const topics = [
  { words: /\bhospitals?\b|ospital/i, matches: f => f.category === "Hospital" },
  { words: /\bclinics?\b|klinika/i, matches: f => f.category === "Clinic" },
  { words: /health cent(?:er|re)|healthcare|medical facilit|sentro.*kalusugan/i, matches: f => f.badge === "H" },
  { words: /\bpolice\b|pulis/i, matches: f => f.badge === "P" },
  { words: /fire station|fire department|\bbfp\b|bumbero/i, matches: f => f.badge === "F" },
  { words: /\bschools?\b|paaralan/i, matches: f => f.badge === "S" },
  { words: /barangay hall|town hall|townhall|\blgu\b|government office|munisipyo/i, matches: f => f.badge === "G" },
];

export function facilityReply(message, state, language = "en") {
  const topic = topics.find(t => t.words.test(message));
  const general = /\bfacilit(?:y|ies)\b|pasilidad/i.test(message);
  if (!topic && !general) return null;
  if (!general && !/where|nearest|closest|nearby|near me|around|find|locat|saan|nasaan|malapit|directions|how.*get|paano.*punta/i.test(message)) return null;
  const fil = language === "fil";
  if (!state || state.status === "loading") return { text: fil ? "Kinukuha pa ang mga pasilidad para sa napiling pin. Magtanong muli maya-maya." : "Facilities for your selected pin are still loading. Ask again in a moment.", facilities: [] };
  if (!["available", "empty"].includes(state.status)) return { text: fil ? "Hindi available ang mga tala ng pasilidad para sa napiling pin. Subukang muli ang pagkuha ng mga pasilidad." : "Facility records for your selected pin are unavailable. Retry the facility lookup.", facilities: [] };
  const matches = state.facilities.filter(f => (!topic || topic.matches(f)) && Number.isFinite(f.distanceKm) && f.distanceKm <= facilityRadiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
  const facilities = matches.slice(0, /nearest|closest|pinakamalapit/i.test(message) ? 1 : 3);
  const intro = facilities.length
    ? fil ? `Pinakamalapit na nakatalang pasilidad sa napiling pin (sa loob ng ${facilityRadiusKm} km):` : `Nearest matching mapped facilities to your selected pin (within ${facilityRadiusKm} km):`
    : fil ? `Walang tumugmang pasilidad sa mga tala sa loob ng ${facilityRadiusKm} km ng pin. Hindi ito nangangahulugang walang pasilidad sa lugar.` : `No matching facility is recorded within ${facilityRadiusKm} km of your pin. This does not mean there are no facilities in the area.`;
  const lines = facilities.map(f => `${f.name} (${f.category}): ${f.distanceKm.toFixed(2)} km ${fil ? "tuwirang distansya" : "straight-line distance"}.`);
  const saved = state.savedAt ? `${fil ? "Naka-save na mga tala mula " : "Saved records from "}${new Date(state.savedAt).toLocaleString(fil ? "fil-PH" : "en-PH")}. ` : "";
  const note = fil ? "Maaaring kulang ang OpenStreetMap. Hindi ko makumpirma ang oras ng pagbubukas, serbisyo, o ruta. Kumpirmahin sa pasilidad o LGU." : "OpenStreetMap coverage may be incomplete. I cannot confirm opening hours, services, or routes. Confirm with the facility or LGU.";
  return { text: [intro, ...lines, saved + note].join("\n\n"), facilities };
}
