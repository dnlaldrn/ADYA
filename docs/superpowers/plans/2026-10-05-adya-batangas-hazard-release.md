# ADYA Phase 2 Batangas Private Demo Implementation Plan

> Scope changed during execution on 2026-10-05: the user requests a private demo, removes independent GIS sign-off from completion, retains automated geometry/import/map and attribution/permitted-use checks, and requires unresolved coverage/classes to remain unknown/ambiguous. The [private demo amendment](../specs/2026-10-05-adya-private-demo-amendment.md) supersedes conflicting release gates below. Original text remains historical; work proceeds inline with no commits or public deployment.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Native inline execution is the retained user preference. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a local private demo using the actual retained Batangas flood, landslide and surge sources in the existing resident application. Independent GIS sign-off is not required for completion. Automated geometry, import and map checks, source attribution and permitted-use checks remain required. Unverified coverage and unresolved class conflicts stay unknown or ambiguous.

**Architecture:** Reuse the completed Phase 1 packet, source review, PostGIS and PMTiles. Use a separate explicit automated-demo acceptance/export profile, lossless streaming import, ambiguity-preserving display and demo validation. Serve the accepted demo through an isolated local instance without publication or a public current-release pointer update.

**Tech Stack:** Existing Node ESM, Python with native GDAL/OGR, PostGIS, Tippecanoe/PMTiles, React/MapLibre, Node test runner, Python unittest and Playwright. No new product dependencies are planned.

**Spec:** [Phase 2 design](../specs/2026-10-05-adya-geometry-acceptance-integration-design.md), amended by the [private demo scope](../specs/2026-10-05-adya-private-demo-amendment.md). Inline execution completed for the amended private demo; see the [verification report](../../hazards/batangas-release-verification.md). Original public-release steps below remain historical and do not indicate unfinished demo gates.

## Active demo completion requirements

- Preserve and hash-verify original archives, members, both candidates and retained diagnostics.
- Record explicit automated authority and method choices without inventing human approvals; export exact geometry, typed attributes and streamed lineage.
- Check source attribution and file-specific permitted local derivative use. Retain scenario/version/applicability limitations.
- Verify streaming transactional import, including all source, staged and supporting evidence immediately before acceptance; demonstrate rollback on late changes.
- Keep unverified evaluated coverage unknown. A display boundary never establishes evaluated hazard coverage or safety.
- Inventory conflicts, preserve exact contacts, and display unresolved positive-area class conflicts as ambiguity with contributing identities. Do not select an undocumented severity.
- Bind actual source/export/policy/product identities, compare native imported binary geometry, decode actual PMTiles and test point outcomes automatically.
- Run the existing resident interface against the real isolated demo API/products on desktop and mobile, with no replacement hazard fixtures.
- Finish automated tests, lint, build and final review. Retain a local run command and evidence report. GIS sign-off, independent expected cases, coverage certification and public deployment are excluded from demo completion.

The remaining task text records the original public-release workflow. Apply the amendment and the requirements above wherever that text calls for human sign-off, independent GIS cases, publication or deployment.

## Global Constraints

- Preserve the dirty checkout and all prior evidence; do not stage, commit, merge or push automatically.
- The user retains inline execution, the existing interface and palette, and the prohibition on inquiries and reviewer recruitment.
- Use a private demo instance with its own accepted candidate, database schema and artifact root.
- Working tools and synthetic tests are intermediate milestones.
- Missing permitted-use or required automated integrity checks block the demo. Unresolved coverage and classification facts stay unknown/ambiguous; missing GIS sign-off does not block completion.
- Public deployment and public dataset approval are outside this task.
- Preserve all original features without an administrative filter.
- No numeric tolerance, automatic severity priority or default method selection is supplied.
- Shared boundaries use the current exact spatial predicates; do not add an epsilon or shift the query point.
- Do not change the current-release pointer during review, export, import or map generation.
- All export manifests retain `releaseEligible: false`; demo geometry acceptance records automated checks and never authorizes public release.
- Reuse completed research and tests. Do not reacquire unchanged archives, repeat completed scientific runs or build another research interface without a specific gap that requires it.
- Keep secrets, private source files and resident coordinates out of tracked artifacts, terminal diagnostics and public bundles. Do not serialize process/environment objects.
- Actual Python geometry verification requires GDAL >= 3.9 and GEOS >= 3.10, as already enforced by Phase 1. Keep importer Linux-runtime verification separate; it performs no MakeValid.
- Demo decisions identify their automated authority. Historical human-review worksheets remain deferred; never invent GIS sign-off.
- Each coding task uses a failing regression test, minimum implementation and focused passing verification. Review its scoped changes before continuing; no automatic commits.

## Review Focus

1. Evidence disappears or changes between review and insertion: verify staged hashes and roll back the whole candidate, retaining the previous pointer. Tasks 2 and 6 own the mutation tests.
2. A huge original feature or millions of pieces exhaust memory: process one original Feature and stream piece rows; do not collect all Features or lineage. Tasks 3, 4 and 6 own bounded-iteration tests.
3. GDAL/JSON silently changes coordinates or typed values: exact selected-coordinate retention, scalar checks and binary database comparisons. Tasks 4 and 6 own precision, unset/null and unsafe-value tests.
4. Individually plausible layers disagree at an overlap or shared coast: evidence-backed within-component masking, cross-component guard and exact contact assessments. Tasks 7 and 9 own display/assessment agreement tests.
5. Synthetic or cached products appear to prove real readiness: real-release identities throughout browser/delivery checks, fixture-free app build and rejected policy/provenance mismatches. Tasks 8 and 9 own these tests.

## File map and execution order

| Unit | Files | Responsibility |
| --- | --- | --- |
| Batangas release evidence | `docs/hazards/batangas-release-checklist.md`, existing source/GIS/status docs; private `var/hazards/phase2/` | Actual open claims, retained evidence, decisions and release progress |
| Acceptance contracts | `tools/hazards/geometry-acceptance-contract.mjs`, `geometry-acceptance-packet.mjs` | Strict review input, complete immutable Phase 1 verification |
| Review preparation | `tools/hazards/geometry-acceptance.mjs`, `geometry-acceptance-report.mjs`, `geometry_acceptance.py`, `geometry-acceptance-worker.py` | CLI, dimension inventory, deferred worksheet and offline review report |
| Export | `tools/hazards/geometry_export.py`, same acceptance worker/orchestrator | Selected full candidates, typed attributes, lineage and completed manifest |
| Derived registry | `shared/hazard-contract.schema.json`, `server/hazards/registry.mjs`, `tools/hazards/source-review.mjs` | Required derived provenance without bypassing existing source gates |
| Streaming import | `tools/hazards/reviewed-export.mjs`, `vector-reader.mjs`, existing `import-release.mjs` | Verified staging/iteration and transactional insertion |
| Map policy | `tools/hazards/map-policy.mjs`, existing `build-products.mjs` | Conflict inventory and display-only documented priority |
| Release binding | existing `validate-release.mjs`, `server/hazards/releases.mjs`, `publish-release.mjs` | Acceptance/source/policy/product identity reconciliation |
| Resident verification | `playwright.batangas.config.mjs`, `tests/batangas-release.spec.mjs`, existing capture script | Actual isolated release, desktop/mobile evidence, no hazard fixture replacement |

Tasks 1 and 5 resolve actual evidence, with no requirement to wait for every software task. Tasks 2 through 4 are sequential; Task 6 consumes Tasks 4 and 5; Task 7 consumes Task 6; Task 8 binds their artifacts; Task 9 requires actual approvals and all needed operational checks. Preserve native sequential execution. Finish independent authorized tasks when one dependency is blocked, without marking the release complete.

## Task 1: Consolidate the real Batangas release checklist

**Files:** Create `docs/hazards/batangas-release-checklist.md`; update `docs/hazards/source-coverage-report.md`, `pilot-acceptance.md` and `gis-review-packet.md` when evidence changes. Private outputs: `var/hazards/phase2/evidence/` and `release-progress.json`.

**Interfaces:** The checklist is the shared human-readable release ledger. Each row has `claim`, `status` (`open`, `evidenced`, `reviewed`), `retainedEvidence`, `missingEvidence`, `nextAction`, `decisionAuthority` and `resultingArtifact`. Private references use the existing `evidence.json` index shape consumed by `loadEvidence(evidenceRoot)`; do not invent a new evidence loader for public research.

- [ ] Read the approved spec and existing public verification, coverage, GIS, geometry and operational reports. Inspect current git status and applicable AGENTS instructions before execution; record the pre-existing dirty scope privately.
- [ ] Write one ledger covering source identities/terms/classes; flood/surge scenarios; coverage/nodata; landslide families/value 4/aggregation; boundary; geometry/pair review; independent original cases; products; operations/privacy/delivery; resident checks; deployment handoff.
- [ ] Check each row against retained files and hashes. Mark prior measurements as retained evidence, not freshly verified output. Every open row must have a specific permissible next action and authority; no vague “await approval” without the exact packet or claim.
- [ ] Reconcile authoritative retained readmes, pinned publisher code and catalogs first. Use read-only public research only for missing claims; retain retrieved files and attribution. No contacts, accounts or reviewer recruitment.
- [ ] Record an early feasibility assessment: which claims can be resolved now, which require independently supplied review, and whether current evidence supports province-wide or a narrower explicit pilot. A narrower scope requires a user-approved amendment; do not silently reduce the target or remove a hazard.

**Check:** All spec release dependencies have ledger rows and actions; no approved dataset, reviewer or research fact is fabricated. This is evidence work, so no artificial unit tests.

## Task 2: Verify immutable packets and strict review decisions

**Files:** Create `tools/hazards/geometry-acceptance-contract.mjs`, `geometry-acceptance-packet.mjs`, `tests/hazards/geometry-acceptance.test.mjs` and `tests/helpers/geometry-acceptance-fixtures.mjs`. Reuse `files.mjs` containment and `geometry-research.mjs` streaming `hashFile`; do not change Phase 1 algorithms.

**Interfaces:**
- `validateAcceptanceReview(value, inventory): AcceptanceReview`; returns a cloned strict validated document or throws.
- `verifyResearchPacket({packetRoot, sourceRoot}): Promise<PacketInventory>`; verifies archives/members, complete manifest/worker/accounting and all artifacts. `PacketInventory` contains `manifestHash`, `sources`, `features`, `pairs` and contained artifact references, never a collection of full geometry or pieces.
- `verifyAcceptanceReview({reviewPath, evidenceRoot, inventory}): Promise<VerifiedReview>`; verifies evidence bytes and eligibility, returning `reviewHash`, `sources`, `blockers`, `evidenceHashes`.
- `EvidenceRef` is `{file, sha256}` relative to its explicitly configured root. `AcceptanceReview` has exact keys `schemaVersion:1`, `purpose:'geometry-acceptance-review'`, `research:EvidenceRef`, `sources`. Each source binds `sourceId`, `hazardId`, `archiveSha256`, `layerMember`, `method`, `disposition`, `reviewer`, `reviewedAt`, `rationale`, `evidenceRefs`, `features`, `pairs`.
- Feature reviews identify `featureId`, disposition, rationale and refs. Pair reviews identify sorted `featureIds`, disposition, rationale, refs, both-method artifact refs and `interpretation` (`preserve-ambiguity`, `documented-rule`, `reject`, `defer`). Accepted pair review means the geometry finding was reviewed; it does not authorize an undocumented class rule.

- [ ] Write tests for unknown fields, three exact source identities, missing/duplicate FIDs and pair/method refs, deferred/rejected export eligibility, missing reviewer/invalid time/rationale/evidence, changed hashes, failed/incomplete packets, archive mismatch and original-invalid baselines. Pin examples: `assert.equal(review.sources[0].disposition,'deferred')`; `await assert.rejects(verifyResearchPacket(mutated), /checksum/i)`; `assert.throws(()=>validateAcceptanceReview(withUnknownField,inventory))`.
- [ ] Run `node --test tests/hazards/geometry-acceptance.test.mjs`; expect a failure for the new missing functions or the new assertions, not an unrelated setup error.
- [ ] Implement the three interfaces. Enforce both valid nonempty 2D candidates, topology equality, empty differences/boundary changes/collapse, complete typed accounting, exact mandatory overlap set and original-invalid unknowns. Deferred preparation may leave method/reviewer fields null; accepted decisions may not. Verify symlink containment and source/output separation, including Windows path casing. Stream all packet JSONL accounting.
- [ ] Add tests for evidence mutation after initial verification, symlink escape, existing destination and invented approval flags. Verify every packet artifact rather than trusting numeric metrics alone.
- [ ] Run the focused suite and existing geometry research tests; expect all pass. Review the contract/verification diff, preserving retained packets.

## Task 3: Prepare the actual dimension-aware review packet

**Files:** Create `tools/hazards/geometry_acceptance.py`, `geometry-acceptance-worker.py`, `geometry-acceptance.mjs`, `geometry-acceptance-report.mjs`, `tests/geometry_acceptance/test_review.py`, `tests/hazards/geometry-acceptance-report.test.mjs`; modify `package.json` for `hazards:geometry-acceptance`.

**Interfaces:**
- Python `intersection_inventory(geometry) -> dict` returns emptiness, component dimensions/counts, degrees length, square-degrees area and finite diagnostic locations; recursive collections retain point/line/polygon distinctions.
- Node `prepareAcceptance({packetRoot, sourceRoot, evidenceRoot, outputRoot, python}): Promise<{status,directory,blockers}>` consumes Task 2 verification and produces `worksheet.json`, `intersection-inventory.json`, `report.html` and a hashed preparation manifest.
- `renderAcceptanceReport({inventory,worksheet,panels}): string` uses escaped bounded data and complete-artifact links. Reuse Phase 1 rendering conventions without altering its report bytes.
- CLI: `npm run hazards:geometry-acceptance -- --mode prepare --packet-root <packet> --source-root <originals> --evidence-root <evidence> --output-root <private-root> --python <python.exe>`; reject unknown/duplicate flags. Export mode is added in Task 4.

- [ ] Write actual OGR tests for point contact, shared line, positive-area polygon, mixed collection, empty geometry and geometry-operation failure. Assert dimensions explicitly, e.g. `self.assertEqual(intersection_inventory(shared_line)['dimensions'], [1])`; failures must not become zeros. Add renderer assertions for escaped attributes, disclosed sampling and no remote assets.
- [ ] Run `python -m unittest discover -s tests/geometry_acceptance -p test_review.py` under the local GDAL environment and `node --test tests/hazards/geometry-acceptance-report.test.mjs`; expect the intended failures.
- [ ] Implement inventories and deferred-only preparation. Bound visual sampling using Phase 1 conventions, process pair geometry one pair at a time, and link full retained artifacts. Do not generate independent expectations or reviewer identity. Add an iterator test proving the next large artifact is not retained before the current one is released.
- [ ] Run focused tests; no missing-GDAL skips. Set process-local PATH to `var/hazards/tools/gdal-env/Library/bin`, GDAL_DATA to `Library/share/gdal`, PROJ_DATA/PROJ_LIB to `Library/share/proj`, and restore them afterward. Use `var/hazards/tools/gdal-env/python.exe`; do not change the global environment.
- [ ] Prepare one actual private packet from `var/hazards/research/2026-10-04/geometry-comparison/runs/run-zLnW9j`. Inspect desktop/mobile report, keyboard controls and complete links. Record actual landslide intersection dimensions and the exact review decisions still needed in Task 1's ledger. Keep preparation `not-approved`, `releaseEligible:false`.

## Task 4: Export selected candidates without coordinate or attribute changes

**Files:** Create `tools/hazards/geometry_export.py`, `tests/geometry_acceptance/test_export.py`; extend the acceptance worker/orchestrator and `tests/hazards/geometry-acceptance.test.mjs`.

**Interfaces:**
- Python `decode_attributes(row) -> dict`, `export_selected(packet_root, verified_review, output_root) -> dict`; reuse `geometry_candidates.geometry_json` for native float serialization, with actual reload/ISO-WKB verification.
- Node `exportAcceptance({packetRoot,sourceRoot,evidenceRoot,reviewPath,outputRoot,python}): Promise<{status,directory,blockers}>`; all three reviewed sources must be accepted before writing completed exports.
- CLI export mode adds `--review <review.json>` to the Task 3 roots. Output per source: `<sourceId>.geojsonl`, `<sourceId>-lineage.jsonl`; final `export-manifest.json` version 1 has `purpose:'geometry-accepted-export'`, `geometryAccepted:true`, `releaseEligible:false`, `research`, `review`, `evidenceHashes`, `toolVersions`, `sourceInventory`, `artifactHashes`. Failure writes a private failure/blocked report, never a completed manifest.
- Feature foreign member `adyaGeometryProvenance` contains `schemaVersion`, `sourceId`, `layer`, `featureId`, `method`, `researchManifestSha256`, `acceptanceReviewSha256`. Lineage rows bind the original attribute row, field metadata/null/unset states, selected candidate and all selected piece references/counts.

- [ ] Write regressions for coordinate `13.614619600000095`, holes/multipart, raw FIDs, scalar real/integer/string/null/unset, unsafe integers, signed zero, nonfinite values and unsupported types. Assertions compare loaded selected ISO-WKB and typed source states, not formatted GDAL JSON text. Assert unset properties are absent, null properties are present with null.
- [ ] Run `python -m unittest discover -s tests/geometry_acceptance -p test_export.py` and the acceptance Node suite; expect intended failures.
- [ ] Implement one-Feature-per-original export with UTF-8 LF JSONL and unchanged properties. Stream candidate rows and piece lineage. A Polygon remains a Polygon in export; no dissolve/repair/reprojection. Verify all supporting bytes again before final manifest; create exclusive directories and finalize the manifest last.
- [ ] Add late-worker failure, changed evidence, missing lineage and iterator memory regressions. Reject JS-unsafe integers and values that cannot preserve the approved JSON/PostGIS path. Complete no export when any decision is rejected/deferred.
- [ ] Run all new Python/Node tests, then export the same synthetic reviewed packet twice into separate directories and compare deterministic artifact hashes. Actual Batangas export waits for Task 5's genuine decisions; do not fabricate them to demonstrate the command.

## Task 5: Resolve Batangas source requirements and retain actual decisions

**Files:** Update Task 1 docs and `docs/hazards/public-source-verification.md`; private `var/hazards/phase2/evidence/evidence.json`, `review/geometry-acceptance-review.json`, `records/`, `record-paths.json`, `display-config.json`, `cases.json`. Registry README may document these artifacts without publishing private bytes.

**Interfaces:** Use `loadEvidence(evidenceRoot)` and `reviewRecordFile(recordPath,evidenceRoot)` from `source-review.mjs`, Task 2 review structure and existing SourceRecord/validation-set schemas. Actual record IDs/meaning/zoom ranges are chosen from evidenced decisions, not hardcoded by this plan.

- [ ] Reconcile file-specific source identity, publisher dates/versions, original field mappings and permitted derivative reuse from Task 1 evidence. Prepare proposed records and cite exact retained evidence for each claim. Unknown resolution/date stays explicitly unknown where the contract permits it.
- [ ] Resolve independently documented coverage/nodata and supported no-intersection behavior. Prepare verified geometry inputs; never use the class-zone union as study extent. If evidence is insufficient, record the exact unavailable claim, searches performed and needed source artifact.
- [ ] Resolve landslide subtype applicability/aggregation and SSA4 scenario alignment. If the supported conclusion requires changing the approved design or an additional repair policy, prepare that concrete amendment before implementing it. Do not force the three Phase 1 selections to represent unverified additional components.
- [ ] Reconcile boundary identity/dates/terms/islands/coastal extent and prepare reviewed boundary input. Do not repair the boundary automatically.
- [ ] Present the complete actual per-feature/pair acceptance packet and source/GIS decisions to the existing authorized reviewer through the user. Retain supplied independent decisions/cases, reviewer identity and evidence hashes. No recruitment or messages to third parties. Continue independent engineering while a decision is pending.
- [ ] After Task 4 and genuine geometry acceptance, export actual selected sources. After Task 6 contract support, run `npm run hazards:review -- --record <each-real-record> --evidence-root <evidence-root>` for every included hazard/boundary record. Expect `approved:true` only with complete supplied review/evidence and matching bytes. A program's `approved` result does not substitute for factual review.

**Check:** Each required ledger row has its retained decision or a precise outstanding external dependency. Source facts can be agent-researched; independent sign-off cannot be agent-invented. Task 5 remains incomplete if required decisions are unavailable.

## Task 6: Bind derived provenance and stream exact exports into PostGIS

**Files:** Modify `shared/hazard-contract.schema.json`, `server/hazards/registry.mjs`, `tools/hazards/source-review.mjs`, `import-release.mjs`; create `reviewed-export.mjs`, `vector-reader.mjs`, `tests/hazards/reviewed-export.test.mjs`, `tests/integration/geometry-acceptance.test.mjs`; extend contracts/registry/import unit tests.

**Interfaces:**
- Optional SourceRecord `geometryProcessing` version 1 has `research`, `review`, `export`, `lineage` EvidenceRefs, `sourceId`, `layerMember`, `archiveSha256`, original member inventory, `method` and `exportSha256`. Original records remain valid; `.geojsonl` hazard input requires this verified profile.
- `verifyDerivedSource(record,evidenceRoot): Promise<DerivedInventory>` in `reviewed-export.mjs` reconciles review/export/lineage/source hashes and exact inventory. It returns scalar identity/count metadata, never all Features.
- `stageVector(reference,{sourceRoot,directory,record,runTool}): Promise<StagedVector>` and `iterateStagedVector(staged): AsyncIterable<Feature>` in `vector-reader.mjs`; direct verified `.geojsonl` versus existing GDAL conversion for legacy formats. `StagedVector` carries file/hash/CRS/count and derived inventory. Reject raw archives as before.
- Preserve `importCandidate(options,{store,runTool})` and existing CLI option names. Verify all staged inventories before BEGIN; iterate them inside the existing candidate transaction. Preserve boundary union handling without collecting all hazard Features.

- [ ] Write tests for optional legacy provenance, required derived profile, unknown provenance fields, wrong method/FID/attrs, forged review, mutated source/sidecar, duplicate/missing Features, 3D or nonfinite/out-of-range coordinates, unsupported class and ZIP import. Assert derived read invokes no `ogr2ogr` JSON conversion.
- [ ] Run `node --test tests/hazards/contracts.test.mjs tests/hazards/registry.test.mjs tests/hazards/import.test.mjs tests/hazards/reviewed-export.test.mjs`; expect intended new failures.
- [ ] Implement strict schema/provenance validation, exclusive streaming staging and two-pass verification/insertion. Direct-reader output stays EPSG:4326 2D without rewrite; reject mutation, unknown feature foreign members and lineage mismatches. Legacy reads preserve their approved conversion behavior while yielding Features one at a time.
- [ ] Add actual isolated PostGIS regressions: import all-three synthetic reviewed exports plus independent synthetic coverage/boundary; compare `ST_AsBinary` against selected geometries, wrapping Polygon to MultiPolygon only as the existing storage constraint requires. Compare FIDs/raw properties/null/unset. Force a late iterator/hash/geometry fault; assert zero candidate rows and unchanged current pointer. Use random test schemas and scoped cleanup.
- [ ] Run the focused unit suites and `node --test tests/integration/geometry-acceptance.test.mjs tests/integration/import.test.mjs tests/integration/store.test.mjs` with privately supplied `TEST_DATABASE_URL` and actual GDAL tools per `docs/hazards/local-testing.md`. Expect passes with zero infrastructure skips. Never print the connection or run destructive tests against the real database.

## Task 7: Make map display agree with documented classification rules

**Files:** Create `tools/hazards/map-policy.mjs`, `tests/hazards/map-policy.test.mjs`, `tests/integration/map-policy.test.mjs`; modify `build-products.mjs`; extend existing product/assessment-policy tests. Preserve `resolveComponent` and `combineHazard` public semantics.

**Interfaces:** `inspectMapPolicy({store,context,displayConfig}): Promise<MapPolicy>` returns `inventory`, `inventorySha256`, `policySha256`, `evidenceHashes`, `blockers`; `displayFeatures({store,context,record,kind,policy}): Promise<Feature[]>` supplies product features with original IDs/raw properties. `MapPolicy` records component/class/FID intersections, their dimensions and documented ordered priorities. Product reports add `mapPolicy` plus Task 6 derived provenance identities.

- [ ] Write tests for positive-area conflicts without rules, complete/incomplete priorities, same-class overlaps, shared point/line contacts, cross-component different classes and SQL failure. Assert no-rule/cross-component conflict blocks; boundary contact retains exact `ambiguous_overlap`; no automatic severity sort.
- [ ] Run `node --test tests/hazards/map-policy.test.mjs tests/hazards/assessment-policy.test.mjs`; expect the new intended failures.
- [ ] Implement inventory inside the reviewed boundary/coverage footprint. For documented complete within-component priority, subtract higher-priority classified polygon unions from lower-priority display geometry only. Retain original IDs/properties on surviving parts; allow empty surviving lower-priority parts, not empty required products. Never alter imported full assessment geometry or use area thresholds.
- [ ] Add actual PostGIS/product tests for triple overlap and fully masked lower-priority Feature, coverage clipping and island/hole/contact cases. Assert union/difference geometry and assessment outcomes, then decode actual generated PMTiles to check IDs/classes/properties and reviewed interior samples. Pixels/tile quantization are not an exact source-coordinate oracle.
- [ ] Run focused unit tests and `node --test tests/integration/map-policy.test.mjs` with actual PostGIS/Tippecanoe. Expect documented priority matches assessment and decoded display, unexplained conflicts fail and source binary geometry is unchanged.

## Task 8: Reconcile review and map identities through validation/publication

**Files:** Modify `validate-release.mjs`, `server/hazards/releases.mjs`, `publish-release.mjs`; extend `tests/hazards/validation.test.mjs`, `publication.test.mjs`, `artifact-finalization.test.mjs`, `tests/integration/geometry-acceptance.test.mjs`.

**Interfaces:** Preserve `validateReleaseAgainstCases(releaseId,validationSet,deps)` and `publishCandidate(releaseId,deps)`. Validation reports add `geometryProvenance` and `mapPolicy` identity inventories copied from verified records/products, plus retained case evidence binding. Publication reconciles them with immutable candidate/source/product identities before any finalization or pointer update. Legacy original-source releases do not require fabricated derived evidence.

- [ ] Write failing tests for swapped acceptance/lineage/export/policy hashes, altered source rules after generation, missing contact/overlap cases, forged synthetic-to-real readiness and a changed product manifest. Assert failed validation and publication preserve the old release; no public pointer change on error.
- [ ] Run `node --test tests/hazards/validation.test.mjs tests/hazards/publication.test.mjs tests/hazards/artifact-finalization.test.mjs`; expect intended new failures.
- [ ] Implement verified reconciliation. Retain existing all-three original-case, mapped-class witness, independent GIS, decoded archive, edge/range, immutable publication and synthetic checks. A reviewed acceptance document is not a publication authorization.
- [ ] Extend the actual isolated integration to validate synthetic derived products and assert publication rejects them without finalizing artifacts or changing the pointer. Do not disable the synthetic guard to obtain a successful publication test. Successful publication of the actual reviewed release is exercised only in Task 9's isolated instance; transaction failure/concurrency checks reuse the existing continuation plan's explicitly isolated harness.
- [ ] Run focused tests and actual integration; review all identity flows from original archive to product report. Reuse the release-verification continuation's required transaction/concurrency/recovery checks rather than claiming unit mocks establish them.

## Task 9: Validate the real Batangas release in the resident application

**Files:** Create `playwright.batangas.config.mjs`, `tests/batangas-release.spec.mjs`, `docs/hazards/batangas-release-verification.md`; modify `playwright.config.mjs` to exclude the real suite from default mocked tests; update the Task 1 ledger, operations/local-testing/status docs and existing capture script only where needed. Private actual artifacts remain under `var/hazards/phase2/releases/<releaseId>/`.

**Interfaces:** The real browser suite requires `BATANGAS_BASE_URL` for an isolated instance and `BATANGAS_ACCEPTANCE_PATH` pointing to reviewed case/release metadata. It uses the actual API/products with no assessment or hazard-archive route fulfillment. Assert the selected release is nonsynthetic and matches the retained validation manifest. Config uses an already prepared production-mode app, not `vite --mode demo`; no automatic publication/deployment in test setup.

- [ ] Audit required runtime, transaction/recovery, delivery and privacy gates against the release-verification continuation. Complete missing applicable checks using its existing tasks and preserve their evidence; do not rerun unchanged checks without a new artifact/runtime or unresolved concern.
- [ ] Once Tasks 5 through 8 pass for actual records, import a new Batangas candidate with existing `hazards:import` flags, generate `hazards:tiles` using reviewed display config and run `hazards:validate` with independently reviewed cases and actual product report. Record all reports/hashes. No `hazards:publish` against the existing current release here.
- [ ] Write browser assertions before real browser verification: correct real release ID; visible selected hazard layer for each of three hazards; source-backed legend and inspected attributes; actual point case classifications/reasons; overlap/contact/both-side cases; holes/islands/coasts; coverage/nodata/outside behavior; reset/refresh/source details/Scout. Require desktop 1280x900 and mobile 390x844, keyboard focus, no horizontal overflow or runtime errors. Add a fixture-replacement guard test and fail immediately if the expected actual release is unavailable.
- [ ] Prepare an isolated instance seeded with the reviewed validated release using the existing publication machinery only in its owned test database/artifact root. Run `npx playwright test --config playwright.batangas.config.mjs`. Retain screenshots and observed case outcomes linked to release/manifest hashes; no invented browser results or substituted synthetic screenshots.
- [ ] Run `npm test`, `npm run lint`, `npm run build`, required actual Python/integration checks, `npm run test:e2e:production` and `git diff --check`. Expect zero failures and no real-suite infrastructure skips presented as passes. Fix demonstrated regressions with targeted tests, then rerun only affected checks.
- [ ] Write the real-release verification report and deployment handoff: exact approved source/acceptance/product/validation identities, reviewed release ID, app configuration, operational/privacy evidence, measured product/delivery behavior, publication commands and exercised rollback/restore procedure. Identify unresolved deployment-specific hosting/configuration choices precisely.
- [ ] Review final completion against every ledger row. If required actual evidence or decisions are missing, mark Phase 2 incomplete with that exact dependency and a reviewable packet, while recording completed intermediate work. If all data/technical/resident criteria pass, report validated and ready to deploy; request authorization only for the concrete public deployment, which remains a separate final action.

## Self-review and execution handoff

Spec coverage: Tasks 1 and 5 own actual evidence resolution and review authority; Tasks 2 and 3 own private packet/decision integrity and intersection dimensions; Task 4 owns lossless export and lineage; Task 6 owns strict provenance/streaming transactional import; Task 7 owns map policy; Task 8 owns validation/publication binding; Task 9 owns actual release, operational prerequisites, resident verification and deployment handoff. All five review-focus items have explicit owning tests. Preparation remains deferred, real approvals remain genuine, original-invalid limitations remain explicit, and synthetic success cannot complete the release.

Interfaces are defined at their producing tasks and consumed by subsequent tasks. New files/tests/commands are planned, not claims of existing implementation or passing verification. Software and actual-data dependencies belong to one release workflow; it does not create independent new product subsystems. Tasks are reviewed inline without staging or commits, preserving the user's chosen execution method.

Please review this implementation plan before execution. After approval, use native inline `superpowers:executing-plans`, beginning with the actual Batangas checklist and retained evidence reconciliation. Public deployment remains separately authorized after a concrete validated handoff exists.
