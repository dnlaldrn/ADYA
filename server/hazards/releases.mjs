import { validateManifest } from "../../shared/hazard-contract.mjs";
import { sha256 } from "../../tools/hazards/files.mjs";
import { flatScenarios, packageKey } from "../../shared/hazard-contract.mjs";
export async function validateCandidate(
  releaseId,
  { store, artifactReader, validationReport },
) {
  const context = await store.getReleaseContext(releaseId, ["accepted"]);
  if (!context)
    return { publishable: false, blockers: ["Accepted release not found"] };
  const blockers = [];
  if (
    context.demo ||
    context.boundaryRecord?.usage === "demo" ||
    context.hazardPackages?.some((h) =>
      h.sourceRecords.some((r) => r.usage === "demo"),
    )
  )
    blockers.push("Private demo records cannot authorize public publication");
  if (
    context.synthetic ||
    context.hazardPackages?.some((h) =>
      h.sourceRecords.some((r) => r.synthetic),
    )
  )
    blockers.push("Synthetic software records cannot authorize a real release");
  if (
    !validationReport?.passed ||
    validationReport.synthetic ||
    validationReport.releaseId !== releaseId
  )
    blockers.push("Passing same-release real-source validation required");
  if (
    !validationReport?.gisReview?.independent ||
    !validationReport.gisReview.reviewer ||
    !validationReport.gisReview.evidenceRef
  )
    blockers.push("Independent original-file GIS evidence required");
  if (!validationReport?.productChecks?.rangeDelivery)
    blockers.push("Verified private-staging range delivery required");
  let manifest = validationReport?.manifest;
  try {
    validateManifest(manifest);
  } catch {
    blockers.push("Complete consistent release manifest required");
    manifest = null;
  }
  if (manifest) {
    if (manifest.releaseId !== releaseId)
      blockers.push("Manifest release identity mismatch");
    const boundary = context.boundaryRecord;
    if (
      !boundary ||
      context.boundaryId !== boundary.componentId ||
      manifest.pilotBoundary.datasetId !== boundary.datasetId ||
      manifest.pilotBoundary.datasetVersion !== boundary.datasetVersion ||
      JSON.stringify(manifest.pilotBoundary.source) !==
        JSON.stringify(boundary.source) ||
      manifest.pilotBoundary.product.datasetId !== boundary.datasetId ||
      ![boundary.componentId, `${boundary.componentId}-boundary`].includes(
        manifest.pilotBoundary.product.componentId,
      ) ||
      manifest.pilotBoundary.product.importedAt !== boundary.importedAt ||
      manifest.pilotBoundary.product.attribution !== boundary.source.attribution
    )
      blockers.push("Manifest boundary does not match accepted import");
    if (flatScenarios(manifest.hazards).length !== context.hazardPackages.length)
      blockers.push("Manifest does not match accepted import");
    for (const hazard of flatScenarios(manifest.hazards)) {
      const accepted = context.hazardPackages.find(
        (h) => packageKey(h) === packageKey(hazard),
      );
      if (
        !accepted ||
        accepted.datasetId !== hazard.datasetId ||
        accepted.datasetVersion !== hazard.datasetVersion ||
        JSON.stringify(accepted.scenario) !== JSON.stringify(hazard.scenario) ||
        JSON.stringify(accepted.sourceRecords) !==
          JSON.stringify(hazard.sourceRecords)
      )
        blockers.push("Manifest does not match accepted import");
      for (const record of accepted?.sourceRecords ?? [])
        if (
          !hazard.products.some(
            (product) =>
              product.kind === "hazard" &&
              product.datasetId === record.datasetId &&
              [record.componentId, `${record.componentId}-hazard`].includes(
                product.componentId,
              ),
          )
        )
          blockers.push("Required component map product missing");
    }
    for (const product of [
      ...flatScenarios(manifest.hazards).flatMap((h) => h.products),
      manifest.pilotBoundary.product,
    ]) {
      try {
        const bytes = await artifactReader(product);
        if (
          sha256(bytes) !== product.sha256 ||
          validationReport.productChecks.archiveHashes?.[product.url] !==
            product.sha256
        )
          blockers.push("Artifact validation/hash mismatch");
      } catch {
        blockers.push("Validated map artifact unavailable");
      }
    }
    for (const record of [
      ...context.hazardPackages.flatMap((h) => h.sourceRecords),
      boundary,
    ].filter(Boolean))
      if (validationReport.inputHashes?.[record.componentId] !== record.sha256)
        blockers.push("Source-validation input hash mismatch");
  }
  return { publishable: blockers.length === 0, blockers, manifest, context };
}
export async function publishCandidate(releaseId, deps) {
  const result = await validateCandidate(releaseId, deps);
  if (!result.publishable) throw new Error(result.blockers.join("; "));
  const client = await deps.store.pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('adya-current-release'))",
    );
    const { rows } = await client.query(
      "SELECT created_at FROM hazard_releases WHERE release_id=$1 AND status='accepted' FOR UPDATE",
      [releaseId],
    );
    if (!rows.length) throw new Error("Candidate is no longer accepted");
    const current = await client.query(
      "SELECT r.created_at FROM current_release c JOIN hazard_releases r USING(release_id)",
    );
    if (current.rows[0] && current.rows[0].created_at > rows[0].created_at)
      throw new Error("Older candidate cannot replace newer current release");
    const manifest = {
      ...result.manifest,
      publishedAt: new Date().toISOString(),
    };
    await deps.finalizeArtifacts(manifest);
    await client.query(
      "UPDATE hazard_releases SET status='published',manifest=$2,validation=$3 WHERE release_id=$1 AND status='accepted'",
      [releaseId, manifest, deps.validationReport],
    );
    await client.query(
      "INSERT INTO current_release(singleton,release_id) VALUES(true,$1) ON CONFLICT(singleton) DO UPDATE SET release_id=EXCLUDED.release_id",
      [releaseId],
    );
    await client.query("COMMIT");
    return manifest;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
