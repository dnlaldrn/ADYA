import { isDeepStrictEqual } from "node:util";
import { validateManifest } from "../../shared/hazard-contract.mjs";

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
  for (const pkg of manifest.hazards) {
    const accepted = context.hazardPackages.find(
      (h) => h.hazardId === pkg.hazardId,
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
