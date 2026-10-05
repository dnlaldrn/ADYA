# ADYA Release Verification Continuation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Use subagent-driven-development only if the user chooses that execution method. This update authorizes planning; it does not start implementation or authorize public deployment.

**Goal:** Close the remaining reproducibility and operational verification gaps, then complete the Batangas release only after original-source approvals and independent GIS evidence are supplied.

**Architecture:** Keep the implemented React client, Node assessment API, PostGIS store, GDAL/Tippecanoe tools, PMTiles and Caddy gateway. First make the Linux build inputs immutable and turn the retained private smoke checks into repeatable isolated checks. Exercise publication transactions and recovery without bypassing the real-source gate; real-data acceptance follows the existing approved contracts.

**Tech Stack:** Existing Node 24, React/Vite, PostgreSQL/PostGIS, GDAL, Tippecanoe, PMTiles, Caddy, Node test runner, Playwright and Windows PowerShell/Docker Desktop.

**Spec:** `docs/superpowers/specs/2026-10-04-adya-batangas-real-hazard-data-design.md`. Preserve the original plan's global constraints. This continuation is grounded in the user's six-stage release checklist and `docs/hazards/linux-staging-evidence.md`; it adds no hazard interpretation or resident feature scope.

## Global Constraints

- "Flood, landslide, and storm surge together, rather than a flood-only release."
- "Do not publish a guessed conversion from SSA identifiers to meters."
- "Do not average or silently select a class."
- "Coordinates belong in the request body, not URL query parameters."
- "All three results appear even when one fails."
- "`?demo` alone must not enable production fixtures."
- "Logs exclude precise coordinates, addresses, and request bodies."
- "If any dataset fails source validation, report the precise blocker and retain the pilot's incomplete status rather than quietly reducing its scope."
- Keep weather, warnings, forecast, rainfall and Prepare unavailable until separate reviewed integrations exist. Retain the existing direct-entry transition, palette, panel, Scout, camera and layer behavior.
- Keep credentials, original evidence, reports, runtime images and backups private and ignored. Bind local services to loopback. Preserve the current host port 5433; container connections remain `db:5432`.
- Run destructive operations only against explicitly named isolated test resources; preserve the existing staging database and all user changes. Do not reset the working tree or stage unrelated files.
- Never clear synthetic markers or introduce a production gate bypass to make operational tests publishable. Synthetic checks establish software behavior only.

## Review Focus

1. A clean build resolves different Debian dependencies despite a saved image: require fixed snapshot inputs and compare full resolved package inventories (Task 1).
2. A test command targets staging or leaves credentials/environment changed after failure: reject unintended database targets and restore environment/resources in finally blocks (Task 2).
3. Artifact finalization succeeds but database commit fails: preserve the previous pointer and allow retry only for identical immutable bytes (Task 3).
4. Concurrent publishers or recovery race a newer release: serialize pointer changes, retain pinned releases and enforce the intended ordering policy (Tasks 3 and 4).
5. Database restore succeeds while evidence or maps are missing/corrupt: reconcile all artifact hashes before declaring a usable restore (Task 4).

## Completed baseline and evidence limits

Recorded on 2026-10-04; these counts are prior verified results, not new tests run while writing this plan.

- [x] Private Linux PostGIS/API/Caddy staging running at `http://localhost:8080`.
- [x] Core API, source-review contracts, assessment policy, client map/session, grounded Scout and release controls implemented.
- [x] 60 unit checks on Windows and 60 in the Linux importer; 2 Linux GDAL/PostGIS integrations.
- [x] Seven actual synthetic PMTiles generated, separately decoded and hash-checked.
- [x] 18 development browser checks, 3 production checks and an additional actual staging unavailable-state browser probe.
- [x] Lint/build pass; demo fixture isolation verified. Large frontend chunks still need device acceptance.
- [x] Actual Caddy full/range/cache/missing-file checks; read-only API role; local coordinate-log probe.
- [x] Isolated test database dump/restore; 66 original-evidence/synthetic-product file backup/restore hashes match.
- [x] Tested importer image saved and reload-tested; resolved packages recorded.
- [x] Manual native repeat-test instructions corrected to preserve environment through try/finally.

These checks do not certify original hazard meaning, coverage, GIS accuracy, external-service privacy, public hosting or real-release recovery. Backups currently share the same disk. No real release is published. Existing publication unit tests use mocked transaction behavior; the current Linux integration suite does not test full publication concurrency or recovery.

## File map and execution order

| Work | Files and responsibility |
| --- | --- |
| Immutable build | `deploy/importer.Dockerfile`; new `deploy/importer-packages.lock.json` for snapshot/direct packages/full inventory digest; new `scripts/verify-importer-runtime.mjs` for version/inventory evidence |
| Repeatable isolation | New `scripts/run-linux-checks.mjs`; `package.json`, `deploy/compose.yaml`, `.env.example`; new `tests/hazards/linux-runner.test.mjs` |
| Generated products/delivery | New `tests/integration/products.test.mjs`, `tests/integration/operations.test.mjs`; shared fixture setup in new `tests/helpers/linux-fixtures.mjs` |
| Publication transactions | `server/hazards/releases.mjs`; new internal `server/hazards/publication-transaction.mjs`; new `tests/integration/publication.test.mjs` |
| Recovery and backups | New `tools/hazards/recover-release.mjs`, `scripts/verify-local-restore.mjs`; new `tests/integration/recovery.test.mjs`, `tests/hazards/recovery.test.mjs` |
| Evidence and gates | `docs/hazards/operations.md`, `local-testing.md`, `linux-staging-evidence.md`, `pilot-acceptance.md`, `gis-review-packet.md`, `source-coverage-report.md` |

Implement Tasks 1 through 4 in order. Original-source review may proceed separately without altering classification behavior. Tasks 5 through 7 depend on external evidence or explicit deployment authorization. Each code task ends with scoped review and an optional scoped commit; no automatic commit of this dirty workspace.

## Task 1: Make clean importer builds reproducible

**Files:** Modify `deploy/importer.Dockerfile`; create `deploy/importer-packages.lock.json`, `scripts/verify-importer-runtime.mjs`; update runtime documentation.

**Interfaces:** Lock JSON contains `{schemaVersion:1,snapshotTimestamp,directPackages,resolvedPackagesSha256,tippecanoeCommit,expectedToolVersions}`. `directPackages` maps each explicitly installed Debian package to its exact version. `verifyRuntime(lock, actual)` returns `{passed, differences}`; the CLI exits nonzero on a mismatch and writes no credentials.

- [ ] **Step 1: Resolve a fixed Debian snapshot against the pinned base image.** Inspect the actual base distribution and apt sources; verify snapshot availability/signatures using official Debian documentation. Select the immutable timestamp that supplies a compatible dependency set, retaining the tested versions where available. Record any necessary version change explicitly; do not invent a timestamp or assume today's repository matches the saved image.
- [ ] **Step 2: Implement fixed source configuration and exact direct-package installation.** Replace mutable sources inside the build, preserve signature verification, and limit expired-metadata handling to the selected historical snapshot. Keep the existing pinned Node manifest and Tippecanoe commit. Record the complete sorted package inventory digest and actual Node/GDAL/Tippecanoe versions in the lock.
- [ ] **Step 3: Implement the runtime verifier.** Compare observed versions and the full inventory digest with the lock; list only fixed tool/package identities on failure. Assert a changed GDAL version or changed transitive-package inventory fails verification.
- [ ] **Step 4: Run two clean builds without altering the running stack.** Build into distinct temporary image tags with `docker build --no-cache -f deploy/importer.Dockerfile -t <test-tag> .`. Run the verifier in both and compare complete package inventories. Expect equal inputs, tool versions and inventories; do not claim byte-identical image layers or PMTiles without measuring them.
- [ ] **Step 5: Run the existing 60 unit checks and 2 integrations in the new image.** Use the existing isolated `adya_linux_test` database and privately constructed test URL; never run against `adya`. Execute `node --test tests/integration/import.test.mjs tests/integration/store.test.mjs` in that image. Retain private logs/image identities and update the report to distinguish source rebuild verification from loading the saved image. Task 2 subsequently makes this invocation repeatable. Review only the scoped Docker/lock/verifier changes.

## Task 2: Make Linux map and operations checks repeatable

**Files:** Create the runner, shared Linux fixtures and product/operations tests from the file map; modify package scripts/Compose only as needed to support isolated test resources.

**Interfaces:** `runLinuxChecks({image,outputRoot}): Promise<{passed,checks,imageIdentity}>`. It owns a unique test Compose project/network, throwaway database volume and gateway mount. `createLinuxFixture({pool,root,releaseId}): Promise<{store,candidate,displayConfig,cleanup}>` creates a random schema and keeps synthetic flags. Add `npm run test:linux` as the safe complete entry point; preserve existing `test:import` behavior.

- [ ] **Step 1: Add runner guard tests.** `rejectsStagingTarget` asserts the runner rejects an override using the `deploy` project, staging volume or database `adya`. `cleanupPreservesCallerEnvironment` asserts failed setup restores all caller environment values and removes only owned resources. Use generated project names and explicitly validated paths.
- [ ] **Step 2: Implement isolated provisioning.** Resolve credentials privately, create the test database with PostGIS, start test API/gateway services without occupying staging ports, and fail on missing prerequisites. Never print resolved Compose configuration or connection URLs. The runner generates any needed test configuration rather than asking users to paste credentials.
- [ ] **Step 3: Add actual product tests.** Import synthetic flood/landslide/surge/boundary fixtures using `importCandidate`, call `buildProducts`, decode all seven archives with `readArchiveSample`, and assert expected original code/displayClass/component IDs and SHA256 values. Add a hole/coverage-edge fixture and verify source-resolution assessment remains unchanged by display zoom configuration.
- [ ] **Step 4: Add actual gateway/permissions/privacy tests.** Verify full bytes, exact 206 range/Content-Range, immutable cache header, missing 404 without SPA HTML, API read-only SELECT and denied INSERT/CREATE. Probe invalid and unavailable requests with distinctive coordinates/address-like strings; scan API/gateway/DB logs without exposing their contents. Keep synthetic archives on the owned test mount, not the staging published mount.
- [ ] **Step 5: Run `npm run test:linux`.** Expect the current two integrations plus all new tests to pass, zero skipped checks and a private report marked `synthetic:true, publicReleaseApproved:false`. Confirm staging remains up, current release remains unavailable and owned test resources are cleaned after both success and a forced failure. Update the repeat instructions and review the new harness/tests.

## Task 3: Verify publication with actual transactions and filesystem failures

**Files:** Modify `server/hazards/releases.mjs`; create internal transaction module and integration test; retain `tools/hazards/publish-release.mjs` and existing unit tests.

**Interfaces:** Extract `commitValidatedRelease(releaseId, {pool,manifest,validationReport,finalizeArtifacts}): Promise<ReleaseManifest>` into the internal transaction module. `publishCandidate(releaseId,deps)` remains the production entry point: it must call the unchanged real-source validation gate before the transaction helper. No CLI, environment flag or API exposes the helper.

- [ ] **Step 1: Add real PostGIS transaction tests in an isolated schema.** Exercise the internal transaction helper with clearly synthetic test manifests, retaining their markers. Test artifact copy failure and failure after artifact finalization but before COMMIT: previous current pointer/status stay unchanged; no partial archive tree is served.
- [ ] **Step 2: Add immutable retry and concurrency tests.** Retry an orphan complete directory with identical bytes succeeds; changed bytes fail. Two separate DB connections contend for the advisory lock; an older candidate cannot replace a newer current release. A pinned old release remains available after the pointer changes.
- [ ] **Step 3: Extract the existing transaction without policy changes.** Preserve the lock, accepted-row FOR UPDATE, ordering check, artifact-before-pointer sequence, rollback and client release. Do not add generic hooks to production solely to simulate tests; inject failures with test-only connection/finalizer wrappers.
- [ ] **Step 4: Assert `publishCandidate` still rejects a synthetic candidate before entering the helper.** Never toggle synthetic records to real or manufacture GIS approval to reach the transaction branch. Existing public-gate unit tests and actual isolated gate rejection must pass.
- [ ] **Step 5: Run `node --test tests/hazards/publication.test.mjs tests/hazards/artifact-finalization.test.mjs` and `npm run test:linux`.** Verify rollback, contention, immutable retries and retained old-release queries against actual PostgreSQL/filesystem behavior. Fix demonstrated failures with regression tests; record this as software evidence, not permission to publish. Review the transaction extraction and tests together.

## Task 4: Add guarded recovery and a complete restore exercise

**Files:** Create recovery tool, local restore runner and tests; update `docs/hazards/operations.md` and evidence report.

**Interfaces:** `recoverRelease({releaseId,expectedCurrentReleaseId,publishedRoot}, {store}): Promise<{previousReleaseId,currentReleaseId}>`. CLI requires both IDs; recovery accepts only an already published target and changes only the current pointer. `verifyLocalRestore({backupRoot,outputRoot}): Promise<{passed,databaseChecks,fileChecks}>` works only in owned isolated test resources and never alters the running staging database.

- [ ] **Step 1: Add failing recovery tests.** Missing/modified archive, unknown/unpublished target or stale expected-current ID must abort before pointer change. A valid published target retains all immutable rows/products. Concurrent recovery/publication use the same advisory lock; stale operator intent fails explicitly.
- [ ] **Step 2: Implement recovery reconciliation.** Validate target manifest, reconcile its accepted context/source identities and verify every product hash. Lock the pointer, check expected current ID, update in one transaction, and emit fixed operation IDs without location data. Recovery is an explicit exception to normal forward-publication ordering, never an import or permission override.
- [ ] **Step 3: Add a full isolated restore test.** Dump a test database containing two release histories, back up retained test evidence and actual generated PMTiles, restore DB and files to separate owned destinations, then query old/current releases and decode served restored archives. An omitted evidence file or corrupt archive must make the report fail even if pg_restore succeeds.
- [ ] **Step 4: Run `node --test tests/hazards/recovery.test.mjs` and `npm run test:linux`.** Expect guarded recovery and DB/file restore checks to pass. Scan operation logs for the sensitive probes from Task 2. Document commands, required operator review and that same-drive copies do not establish off-device durability.
- [ ] **Step 5: Update the evidence report and review.** Keep actual real-release failover, off-device backups, scheduling and production monitoring pending until their own checks occur.

## Task 5: Obtain original-source approval before changing hazard interpretation

**Owner:** Publisher/GIS reviewer, with preparation by the agent and coordination by the user.

**Files:** `docs/hazards/gis-review-packet.md`, `source-coverage-report.md`, `data/hazards/registry/README.md`; approved record files and retained evidence remain private under `var/hazards/`.

- [ ] Obtain file-specific provenance, terms, attribution and class mappings for all three hazards.
- [ ] Reconcile landslide LH/HAZ and subtype applicability/overlap rules; reconcile SSA4's exact documented meaning without guessing meters.
- [ ] Obtain independent coverage/nodata evidence and approve the Batangas boundary, islands/coastal edges and terms.
- [ ] Record publisher/source versions, dates and resolution, preserving explicit unknowns. Retain original checksums and documented conversion/member evidence for supported GeoJSON/FlatGeobuf inputs.
- [ ] Run `npm run hazards:review -- --record <private-record.json> --evidence-root <private-evidence-root>` for each approved record. This verifies records/bytes, not the publisher's factual interpretation. Record any remaining blocker; no partial all-three release.

This is an external evidence gate. Do not substitute agent-written approvals or send the draft inquiry without explicit instruction.

## Task 6: Import approved data and verify the real resident journey

**Depends on:** Task 5, stable tested runtime, independent GIS reviewer.

**Files:** Existing import/build/validation tools and capture script; private reviewed cases/products/reports; acceptance/source-coverage documents. Modify assessment/UI code only when reviewed evidence or an actual defect establishes a necessary change.

- [ ] Import three hazards and approved boundary into a new candidate with `hazards:import`; retain originals and conversion checksums.
- [ ] Generate `hazards:tiles` products from that same accepted release with reviewed display limits/rationale.
- [ ] Have an independent reviewer author all-three expected cases covering classes/subtypes, boundaries/both sides, holes, overlaps, multipart/islands, coastal/inland/outside points and nodata. Compare source geometry and generated products in QGIS.
- [ ] Run `hazards:validate` with that accepted release, reviewed cases, product report and independent GIS/edge/delivery evidence. Resolve every unexplained mismatch with meaningful regression tests.
- [ ] Verify search/transition/results/layers/legends/sources/reset/refresh/Scout with real data on desktop/phone, keyboard, reduced motion and slower devices. Preserve unavailable weather/warnings/Prepare. Capture using `scripts/capture-resident.mjs` and reviewed cases, without production fixture fallback.
- [ ] Record final real-source evidence and rerun relevant unit/integration/browser checks. Neither the synthetic baseline nor raw pass counts complete this task.

## Task 7: Final operations review and authorized public deployment

**Depends on:** All required real-source gates and the user's explicit deployment authorization.

- [ ] Resolve geocoding/basemap production access, attribution, usage limits and privacy from current official provider terms. Test external-service failure behavior and record findings.
- [ ] Exercise real-release delivery/cache/version consistency, reviewed recovery and complete backup/restore. Choose an off-device backup destination and verify it before scheduling backups.
- [ ] Present final gate evidence and measured workload, then choose hosting/domain/budget with the user.
- [ ] Configure HTTPS, production secrets, read-only API access, logging controls, monitoring and scheduled backups. Name maintenance, dataset-update and incident-recovery owners.
- [ ] Obtain authorization for the concrete deployment, deploy, and run public-environment checks. Preserve old pinned releases and an exercised rollback path.

## Self-review and handoff

Spec coverage is preserved through the original implementation plus Tasks 5 through 7; this plan's new implementation is limited to build and operations verification. Review-focus cases map to Tasks 1 through 4. Planned interfaces preserve existing public contracts and synthetic gates; no source approval is represented as completed. File paths and existing commands were checked against the repository. New tests/commands are explicitly planned and must not be reported as passing before execution.

Recommended execution is native, task-by-task, starting with Task 1, because these runtime and test-harness changes share isolation and evidence requirements. The user requested this plan update only; runtime/application implementation begins with a subsequent execution instruction. Record scoped verification and review after each task rather than repeating already completed feature development.
