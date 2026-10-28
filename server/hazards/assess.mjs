import {
  validateRequest,
  validateAssessment,
  nestByHazard,
} from "../../shared/hazard-contract.mjs";
export class ReleaseUnavailable extends Error {
  constructor() {
    super("Requested release is unavailable");
    this.name = "ReleaseUnavailable";
  }
}
export function matchClass(attributes, mappings) {
  const matching = mappings.filter((mapping) =>
    Object.entries(mapping.values).every(([field, value]) =>
      Object.is(attributes[field], value),
    ),
  );
  if (new Set(matching.map((mapping) => mapping.displayClass)).size !== 1)
    return undefined;
  return matching[0];
}
export function resolveComponent(matches, record) {
  const sourceClassifications = matches.features.map((feature) => ({
    componentId: record.componentId,
    datasetId: record.datasetId,
    datasetVersion: record.datasetVersion,
    featureId: String(feature.feature_id),
    subtype: record.subtype,
    values: feature.attributes,
    source: record.source,
  }));
  const unavailable = (reason, coverageStatus = "supported_at_point") => ({
    state: "unavailable",
    reason,
    classification: null,
    coverageStatus,
    sourceClassifications,
  });
  const coverageStatus = matches.coverage
    ? "supported_at_point"
    : "unverified_at_point";
  const available = (classification) => ({
    state: "available",
    reason: null,
    classification,
    coverageStatus,
    sourceClassifications,
    ...(!matches.coverage ? { classificationBasis: "demo_source_map" } : {}),
  });
  if (!matches.coverage && record.usage !== "demo")
    return unavailable("coverage_unverified", "unverified_at_point");
  if (matches.nodata) {
    if (matches.features.length && !record.rules.nodataPrecedence)
      return unavailable("ambiguous_overlap", "explicit_nodata");
    if (
      !matches.features.length ||
      record.rules.nodataPrecedence?.action !== "classified"
    )
      return unavailable("explicit_nodata", "explicit_nodata");
  }
  if (!matches.coverage && !matches.features.length)
    return unavailable("coverage_unverified", "unverified_at_point");
  if (!matches.features.length)
    return record.rules.noIntersectionClass
      ? available(record.rules.noIntersectionClass.classification)
      : unavailable("absence_semantics_unverified");
  const mapped = matches.features.map((feature) =>
    matchClass(feature.attributes, record.classMapping),
  );
  if (mapped.some((mapping) => !mapping))
    return unavailable("unsupported_classification", coverageStatus);
  const classes = [...new Set(mapped.map((mapping) => mapping.displayClass))];
  if (classes.length === 1) return available(classes[0]);
  const priority = record.rules.overlapResolution?.priority;
  if (priority && classes.every((label) => priority.includes(label)))
    return available(priority.find((label) => classes.includes(label)));
  return unavailable("ambiguous_overlap", coverageStatus);
}
function common(records, key) {
  const values = records.map((record) => record[key]);
  return values.every(
    (value) => JSON.stringify(value) === JSON.stringify(values[0]),
  )
    ? values[0]
    : null;
}
export function combineHazard(results, hazardPackage, assessedAt) {
  const records = hazardPackage.sourceRecords;
  const coverageStatus = results.some(
    (result) => result.coverageStatus === "unverified_at_point",
  )
    ? "unverified_at_point"
    : "supported_at_point";
  const base = {
    hazardId: hazardPackage.hazardId,
    datasetId: hazardPackage.datasetId,
    datasetVersion: hazardPackage.datasetVersion,
    scenario: hazardPackage.scenario,
    informationType: "Modeled susceptibility",
    source: records[0].source,
    datasetDate: common(records, "datasetDate"),
    importedAt: records
      .map((record) => record.importedAt)
      .sort()
      .at(-1),
    assessedAt,
    resolution: common(records, "resolution"),
    limitations: [
      ...new Set([
        ...hazardPackage.limitations,
        ...records.flatMap((record) => record.limitations),
      ]),
    ],
    sourceClassifications: results.flatMap(
      (result) => result.sourceClassifications ?? [],
    ),
  };
  if (
    records.some((r) => r.usage === "demo") &&
    !results.some((r) => r.state === "error") &&
    results.some((r) =>
      ["coverage_unverified", "ambiguous_overlap"].includes(r.reason),
    )
  ) {
    const classes = records.flatMap((record) => {
      const contributing = base.sourceClassifications
        .filter((s) => s.componentId === record.componentId)
        .map((s) => matchClass(s.values, record.classMapping)?.displayClass);
      const priority = record.rules.overlapResolution?.priority;
      return contributing.length &&
        contributing.every(Boolean) &&
        priority &&
        contributing.every((label) => priority.includes(label))
        ? [priority.find((label) => contributing.includes(label))]
        : contributing.filter(Boolean);
    });
    if (
      results.some((r) => r.reason === "ambiguous_overlap") ||
      new Set(classes).size > 1
    )
      return {
        ...base,
        state: "unavailable",
        reason: "ambiguous_overlap",
        classification: null,
        coverageStatus: results.some(
          (r) => r.coverageStatus === "unverified_at_point",
        )
          ? "unverified_at_point"
          : "supported_at_point",
      };
  }
  const problem =
    results.find((result) => result.state === "error") ??
    results.find((result) => result.state === "unavailable");
  if (problem)
    return {
      ...base,
      state: problem.state,
      reason: problem.reason,
      classification: null,
      coverageStatus: problem.coverageStatus,
    };
  const classes = [...new Set(results.map((result) => result.classification))];
  if (classes.length !== 1)
    return {
      ...base,
      state: "unavailable",
      reason: "ambiguous_overlap",
      classification: null,
      coverageStatus,
    };
  return {
    ...base,
    state: "available",
    reason: null,
    classification: classes[0],
    coverageStatus,
    ...(results.some(
      (result) => result.classificationBasis === "demo_source_map",
    )
      ? { classificationBasis: "demo_source_map" }
      : {}),
  };
}
export async function assessReleasePoint(
  point,
  context,
  { store, diagnostic = () => {}, clock = () => new Date() },
) {
  validateRequest({ ...point, releaseId: context.releaseId });
  const assessedAt = clock().toISOString();
  const eligible = await store.isEligible(point, context.boundaryId);
  const hazards = await Promise.all(
    context.hazardPackages.map(async (hazardPackage) => {
      if (!eligible)
        return {
          ...combineHazard([], hazardPackage, assessedAt),
          state: "unavailable",
          reason: "outside_pilot",
          coverageStatus: "outside_pilot",
          classification: null,
        };
      const settled = await Promise.allSettled(
        hazardPackage.sourceRecords.map(async (record) => {
          const matches = await store.queryComponent(
            point,
            context.releaseId,
            record.componentId,
          );
          const result = resolveComponent(matches, record);
          if (result.reason === "unsupported_classification")
            diagnostic("unsupported_classification", {
              releaseId: context.releaseId,
              componentId: record.componentId,
            });
          return result;
        }),
      );
      const results = settled.map((entry, index) => {
        if (entry.status === "fulfilled") return entry.value;
        diagnostic("query_failed", {
          releaseId: context.releaseId,
          componentId: hazardPackage.sourceRecords[index].componentId,
        });
        return {
          state: "error",
          reason: "query_failed",
          classification: null,
          coverageStatus: "unverified_at_point",
          sourceClassifications: [],
        };
      });
      return combineHazard(results, hazardPackage, assessedAt);
    }),
  );
  return validateAssessment({
    point,
    releaseId: context.releaseId,
    assessedAt,
    hazards: nestByHazard(hazards, context.defaultScenarios ?? {}, "results"),
    ...(context.demo ? { usage: "demo" } : {}),
  });
}
export async function assessPoint(request, deps) {
  validateRequest(request);
  const manifest = await deps.store.getPublishedRelease(request.releaseId);
  if (!manifest) throw new ReleaseUnavailable();
  const context = await deps.store.getReleaseContext(request.releaseId, [
    "published",
  ]);
  if (!context) throw new ReleaseUnavailable();
  return assessReleasePoint(
    { latitude: request.latitude, longitude: request.longitude },
    context,
    deps,
  );
}
