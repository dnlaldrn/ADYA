import { titles, presentHazard } from "./presentation.js";
import { pickScenario } from "../../shared/hazard-contract.mjs";
import { weatherQuestion } from "../../shared/forecast-day.mjs";

const hazardWords = {
  // Not "bahay", "bahagya", "bahala", "bahaghari".
  flood: /flood|baha(?![ygl])/i,
  landslide: /landslide|guho/i,
  surge: /surge|daluyong/i,
};
const general =
  /prone|hazard|\brisk|panganib|delikado|susceptib|assessment|result/i;
// Warnings, evacuation and what-to-do questions keep their own answers (PAGASA feed, safety refusal, the model).
const otherPath =
  /warning|alert|signal|advisor|babala|typhoon|bagyo|pagasa|evacuat|lumikas|prepar|handa|gagawin|to do\b|should (i|we) do|tips/i;
const safety = /\bsafe|ligtas/i;

const copy = {
  en: {
    intro: "NOAH hazard maps at your pinned location:",
    source: "Source",
    caveat:
      "These are modeled hazard levels for this point, not current conditions and not a guarantee of safety.",
    safety:
      "I can't tell you whether it's safe. Follow your barangay or LGU, and PAGASA. ",
    loading: "The hazard assessment is still loading. Ask again in a moment.",
    none: "No hazard result is available for this location.",
    offline: " Offline, only the saved area has one.",
    unavailable: "Unavailable",
    noResult: "This hazard has no validated result.",
  },
  fil: {
    intro: "Mga hazard map ng NOAH sa iyong naka-pin na lokasyon:",
    source: "Pinagmulan",
    caveat:
      "Mga na-modelong antas ng hazard ito para sa puntong ito, hindi kasalukuyang kalagayan at hindi garantiya ng kaligtasan.",
    safety:
      "Hindi ko masasabi kung ligtas. Sundin ang iyong barangay o LGU, at ang PAGASA. ",
    loading: "Naglo-load pa ang hazard assessment. Magtanong muli maya-maya.",
    none: "Walang hazard result para sa lokasyong ito.",
    offline: " Kapag offline, ang naka-save na lugar lang ang mayroon.",
    unavailable: "Hindi available",
    noResult: "Walang validated na resulta ang hazard na ito.",
  },
};

// Scout's hazard answer, built by code from the assessment on screen so it is the same online and offline.
// Returns null when the message is not a hazard-level question.
export function hazardReply(
  message,
  { session, language = "en", online = true } = {},
) {
  if (otherPath.test(message)) return null;
  const named = Object.keys(hazardWords).filter((id) =>
    hazardWords[id].test(message),
  );
  // A general word in a weather question ("risk of rain tomorrow") is a forecast question.
  if (
    !named.length &&
    (!general.test(message) || weatherQuestion.test(message))
  )
    return null;
  const t = copy[language] ?? copy.en;
  if (!session?.assessment)
    return {
      text: session?.phase?.startsWith("loading")
        ? t.loading
        : t.none + (online ? "" : t.offline),
    };
  const publishers = new Set();
  const lines = (named.length ? named : Object.keys(hazardWords)).map((id) => {
    const entry = session.assessment.hazards.find((h) => h.hazardId === id);
    const result = entry && pickScenario(entry);
    if (!result) return `• ${titles[id]}: ${t.unavailable} — ${t.noResult}`;
    const pkgEntry = session.release?.hazards.find((h) => h.hazardId === id);
    const view = presentHazard(
      result,
      language,
      pkgEntry && pickScenario(pkgEntry, result.scenario?.id),
    );
    if (result.state !== "available")
      return `• ${titles[id]}: ${view.label} — ${view.description}`;
    if (result.source?.publisher) publishers.add(result.source.publisher);
    // Keep the note the panel shows with a level (unverified coverage, the Very low caveat).
    const note =
      view.description === result.scenario.meaning
        ? ""
        : ` ${view.description}`;
    return `• ${titles[id]}: ${view.label} (${result.scenario.meaning})${note}`;
  });
  const source = publishers.size
    ? `${t.source}: ${[...publishers].join(", ")}. `
    : "";
  return {
    text: `${safety.test(message) ? t.safety : ""}${t.intro}\n${lines.join("\n")}\n\n${source}${t.caveat}`,
  };
}
