import { pickScenario } from "../../shared/hazard-contract.mjs";
export function shortenAttribution(text) {
  return text
    .replaceAll(
      "HDX Philippines COD-AB administrative boundaries, CC BY-IGO; catalog attribution retained.",
      "HDX Philippines COD-AB (CC BY-IGO)",
    )
    .replaceAll(
      "DOST-Project NOAH, UP NOAH and contributors. ODbL; original source readme citations retained.",
      "DOST-Project NOAH, UP NOAH & contributors (ODbL)",
    );
}

export const titles = {
  flood: "Flood",
  landslide: "Landslide susceptibility",
  surge: "Storm surge",
};
export const icons = { flood: "flood", landslide: "mountain", surge: "wave" };
export const reasons = {
  outside_pilot: "Outside pilot coverage",
  explicit_nodata: "The source marks this point as nodata.",
  coverage_unverified: "Coverage at this point has not been verified.",
  absence_semantics_unverified:
    "No classified zone intersects this point; source semantics do not establish a classification.",
  ambiguous_overlap:
    "Overlapping source data could not be resolved using a documented rule.",
  unsupported_classification:
    "The original classification is not supported by the verified mapping.",
  query_failed:
    "This hazard assessment failed. Retry for the same point and release.",
  source_unavailable: "The verified source is unavailable.",
};
const unknown = (value) =>
  value === null || value === undefined || value === ""
    ? "Not supplied by source"
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value);
function mappedSourceLevels(result, hazardPackage) {
  if (
    !hazardPackage ||
    hazardPackage.hazardId !== result.hazardId ||
    hazardPackage.datasetId !== result.datasetId ||
    hazardPackage.datasetVersion !== result.datasetVersion ||
    !hazardPackage.sourceRecords.every((record) => record.usage === "demo")
  )
    return [];
  const levels = (result.sourceClassifications ?? []).map((item) => {
    const record = hazardPackage.sourceRecords.find(
      (record) =>
        record.componentId === item.componentId &&
        record.datasetId === item.datasetId &&
        record.datasetVersion === item.datasetVersion,
    );
    const mappings =
      record?.classMapping.filter((mapping) =>
        Object.entries(mapping.values).every(([field, value]) =>
          Object.is(item.values[field], value),
        ),
      ) ?? [];
    return new Set(mappings.map((mapping) => mapping.displayClass)).size === 1
      ? mappings[0]
      : null;
  });
  if (levels.some((level) => !level)) return [];
  return [
    ...new Map(levels.map((level) => [level.displayClass, level])).values(),
  ].sort((a, b) => a.order - b.order);
}
export function presentHazard(result, language = "en", hazardPackage) {
  const title = titles[result.hazardId];
  const mappedDescription = language === "fil"
    ? "Antas mula sa pinagmulang mapa sa napiling punto. Hindi pa nabeberipika ang saklaw ng datos sa puntong ito."
    : `Mapped source level at the selected point. ${reasons.coverage_unverified}`;
  const levelLabel = (level) =>
    language === "fil"
      ? `${level} na antas ng hazard`
      : `${level} hazard level`;
  let label =
    result.state === "available"
      ? levelLabel(result.classification)
      : result.state === "loading"
        ? language === "fil"
          ? "Naglo-load"
          : "Loading"
        : result.state === "error"
          ? language === "fil"
            ? "May error"
            : "Error"
          : language === "fil"
            ? "Hindi available"
            : "Unavailable";
  let description = result.reason
    ? (reasons[result.reason] ?? "Source information unavailable.")
    : result.state === "available"
      ? result.scenario.meaning
      : result.state === "loading"
        ? "Fetching a verified assessment for the selected point."
        : "No published hazard release is available.";
  let paletteKey =
    result.state === "available"
      ? (hazardPackage?.legend.find(
          (entry) => entry.displayClass === result.classification,
        )?.paletteKey ?? null)
      : null;
  let indicator = result.state;
  // The documented no-intersection class (Very low inside verified coverage) carries no source colour and a safety caveat.
  if (
    result.state === "available" &&
    hazardPackage?.sourceRecords.some(
      (record) =>
        record.rules.noIntersectionClass?.classification ===
        result.classification,
    )
  ) {
    label = levelLabel(result.classification);
    indicator = "none";
    paletteKey = null;
    description =
      "NOAH mapped this area for this scenario and found no hazard zone at this point, so the risk is very low. This is not a guarantee of safety.";
  }
  if (
    result.state === "available" &&
    result.classificationBasis === "demo_source_map"
  ) {
    label = levelLabel(result.classification);
    indicator = "source";
    description = mappedDescription;
  }
  if (
    result.state === "unavailable" &&
    ["coverage_unverified", "ambiguous_overlap"].includes(result.reason) &&
    hazardPackage?.sourceRecords.every((record) => record.usage === "demo")
  ) {
    const levels = mappedSourceLevels(result, hazardPackage);
    if (result.reason === "ambiguous_overlap" || levels.length > 1) {
      label = language === "fil" ? "Hindi tiyak" : "Ambiguous";
      indicator = "ambiguous";
      description = `${levels.length ? `Source maps: ${levels.map((level) => level.displayClass).join(", ")}. ` : ""}${reasons.ambiguous_overlap} ${reasons.coverage_unverified}`;
    } else if (levels.length === 1) {
      label = levelLabel(levels[0].displayClass);
      paletteKey = levels[0].paletteKey;
      indicator = "source";
      description = mappedDescription;
    } else {
      label = language === "fil" ? "Hindi alam" : "Unknown";
      indicator = "unknown";
    }
  }
  return {
    title,
    label,
    description,
    paletteKey,
    indicator,
    details: {
      "Information type": unknown(result.informationType),
      "Source agency": unknown(result.source?.publisher),
      "Original reference": unknown(result.source?.originalReference),
      Distributor: unknown(result.source?.distributor),
      Attribution: unknown(result.source?.attribution),
      "Dataset / version": result.datasetId
        ? `${result.datasetId} / ${result.datasetVersion}`
        : "Not supplied by source",
      "Dataset date": unknown(result.datasetDate),
      "Import time": unknown(result.importedAt),
      "Assessment time": unknown(result.assessedAt),
      "Coverage at selected point": unknown(result.coverageStatus),
      "Spatial resolution": unknown(result.resolution),
      "Scenario / meaning": result.scenario
        ? `${result.scenario.id}: ${result.scenario.meaning}`
        : "Not supplied by source",
    },
  };
}
export function buildLegend(manifest, hazardId, scenarioId) {
  const hazard = manifest?.hazards.find((item) => item.hazardId === hazardId);
  const pkg = hazard && pickScenario(hazard, scenarioId);
  const entries = pkg?.legend ?? [];
  const veryLow = pkg?.sourceRecords.find((r) => r.rules.noIntersectionClass)
    ?.rules.noIntersectionClass.classification;
  const levels = [
    ...new Map(entries.map((entry) => [entry.displayClass, entry])).values(),
  ].sort((a, b) => a.order - b.order);
  return veryLow
    ? [{ displayClass: veryLow, paletteKey: null, order: 0, veryLow: true }, ...levels]
    : levels;
}
export const disconnectedConditions = [
  { id: "warnings", icon: "warning", integration: "Official warning feed" },
  { id: "weather", icon: "rain", integration: "Current weather provider" },
  { id: "forecast", icon: "chart", integration: "Forecast provider" },
  {
    id: "rainfall",
    icon: "satellite",
    integration: "Satellite rainfall provider",
  },
];
