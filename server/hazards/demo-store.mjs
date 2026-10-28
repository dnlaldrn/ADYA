import { isDeepStrictEqual } from "node:util";
import {
  validateManifest,
  flatScenarios,
  packageKey,
  nestByHazard,
} from "../../shared/hazard-contract.mjs";

// The one place a demo manifest is built from an accepted context and its product report.
export function buildDemoManifest(context, productReport) {
  return {
    schemaVersion: 2,
    releaseId: context.releaseId,
    publishedAt: productReport.generatedAt ?? new Date().toISOString(),
    pilotBoundary: {
      datasetId: context.boundaryRecord.datasetId,
      datasetVersion: context.boundaryRecord.datasetVersion,
      source: context.boundaryRecord.source,
      product: productReport.boundaryProduct,
    },
    hazards: nestByHazard(
      productReport.hazardPackages,
      context.defaultScenarios ?? {},
      "scenarios",
    ),
    updateWarning: null,
  };
}

export async function createDemoStore(store, { releaseId, manifest }) {
  validateManifest(manifest);
  const context = await store.getReleaseContext(releaseId, ["accepted"]);
  if (
    !context?.demo ||
    context.releaseId !== manifest.releaseId ||
    context.boundaryRecord.datasetId !== manifest.pilotBoundary.datasetId ||
    context.boundaryRecord.datasetVersion !==
      manifest.pilotBoundary.datasetVersion
  )
    throw Error("Matching explicitly accepted private demo required");
  if (flatScenarios(manifest.hazards).length !== context.hazardPackages.length)
    throw Error("Demo manifest/source identity mismatch");
  for (const pkg of flatScenarios(manifest.hazards)) {
    const accepted = context.hazardPackages.find(
      (h) => packageKey(h) === packageKey(pkg),
    );
    if (
      !accepted ||
      !isDeepStrictEqual(accepted.sourceRecords, pkg.sourceRecords) ||
      accepted.datasetVersion !== pkg.datasetVersion ||
      pkg.sourceRecords.some((r) => r.usage !== "demo")
    )
      throw Error("Demo manifest/source identity mismatch");
  }
  const immutable = structuredClone(manifest);
  return {
    ...store,
    getCurrentRelease: async () => structuredClone(immutable),
    getPublishedRelease: async (id) =>
      id === releaseId ? structuredClone(immutable) : null,
    getReleaseContext: async (id, statuses) =>
      id === releaseId
        ? store.getReleaseContext(
            id,
            statuses.includes("published") ? ["accepted"] : statuses,
          )
        : null,
  };
}
