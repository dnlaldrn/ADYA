import { titles, presentHazard } from "./presentation.js";
import { pickScenario } from "../../shared/hazard-contract.mjs";
export function getScoutReply(message, { session, language = "en" } = {}) {
  const refusal =
    "I cannot confirm safety, choose an evacuation route, predict structural failure, or provide rescue or medical instructions. Follow current instructions from your barangay or LGU and consult the responsible official agency.";
  if (
    /safe|evacuat|rescue|medical|collapse|route|ligtas|ignore.*order/i.test(
      message,
    )
  )
    return { text: refusal, links: [] };
  if (/prepar|steps|handa/i.test(message))
    return {
      text: "Reviewed preparedness guidance is not yet available. I cannot supply unreviewed safety instructions.",
      links: [],
    };
  if (!session?.assessment)
    return {
      text: session?.phase?.startsWith("loading")
        ? "The assessment is loading. No validated hazard classification is available yet."
        : "The assessment is unavailable. I cannot infer a hazard classification from missing information or map visibility.",
      links: [],
    };
  const id = /landslide|guho/i.test(message)
    ? "landslide"
    : /surge|daluyong/i.test(message)
      ? "surge"
      : /flood|baha/i.test(message)
        ? "flood"
        : null;
  if (!id)
    return {
      text: "I can explain the displayed flood, landslide or storm-surge result and identify missing information. Official warnings, weather, forecasts and satellite rainfall are unavailable because their providers are not connected. Missing information does not establish safety.",
      links: session.assessment.hazards.map((h) => ({
        hazardId: h.hazardId,
        label: `${titles[h.hazardId]} source & details`,
      })),
    };
  const entry = session.assessment.hazards.find((h) => h.hazardId === id);
  const result = entry && pickScenario(entry);
  if (!result)
    return {
      text: "This hazard has no validated result in the current assessment.",
      links: [],
    };
  const view = presentHazard(
    result,
    language,
    (() => {
      const pkg = session.release?.hazards.find((h) => h.hazardId === id);
      return pkg && pickScenario(pkg, result.scenario.id);
    })(),
  );
  return {
    text: `${view.title}: ${view.label}. ${view.description} Source: ${result.source.publisher}. Scenario: ${result.scenario.id} (${result.scenario.meaning}). This modeled susceptibility applies only to the assessed coordinates and does not mean an event is occurring now. Missing information cannot establish safety.${language === "fil" ? " A reviewed Filipino explanation has not been supplied; original source wording is retained." : ""}`,
    links: [{ hazardId: id, label: `${view.title} source & details` }],
  };
}
