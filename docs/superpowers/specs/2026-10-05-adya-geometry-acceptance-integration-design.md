# ADYA Phase 2 Batangas private demo

> Superseded where conflicting by the user-authorized [private demo amendment](2026-10-05-adya-private-demo-amendment.md), 2026-10-05. Independent GIS sign-off is no longer a demo completion requirement. Automated geometry/import/map checks, attribution, permitted use and explicit unknown/ambiguous handling remain required.

Date: 2026-10-05 (Asia/Taipei). Status: inline implementation authorized; private-demo scope amended by the user. Public publication remains outside this task. See the [implementation plan](../plans/2026-10-05-adya-batangas-hazard-release.md).

## Intent and agreed scope

The current outcome is a private local demonstration using actual retained Batangas sources. Connect the completed geometry comparison to source review, exact export, transactional PostGIS import, PMTiles and the existing resident interface. Independent GIS sign-off is no longer a completion requirement. Automated geometry, import and map checks, source attribution and permitted-use checks remain mandatory.

The user retains inline execution, the existing interface and palette, and the prohibition on inquiries and reviewer recruitment. Preserve the dirty checkout and all prior evidence; do not stage, commit, merge or push automatically. Use explicit demo records and an isolated local database/artifact root; public publication rejects these records.

Demo completion requires verified actual-source export/import/map identities, automatic geometry and assessment checks, decoded products, desktop/mobile behavior and a local run/evidence handoff. Unverified coverage remains unknown and unresolved conflicting classifications remain ambiguous. Independent expected cases, province-wide coverage certification and deployment handoff are excluded. The detailed [demo amendment](2026-10-05-adya-private-demo-amendment.md) governs conflicting requirements in the original public-release design retained below.

## Verified baseline

- Phase 1 is implemented. Complete packets `run-zLnW9j` and `run-ASRxa3` under `var/hazards/research/2026-10-04/geometry-comparison/runs/` contain all nine selected-layer features, 18 full candidates and 1,758,512 lineage-linked pieces. Independent verification found all 112 deterministic artifact hashes identical and original archives unchanged.
- Both methods produce valid, nonempty polygon candidates with equal polygon topology, empty symmetric differences, empty added/missing boundary linework and no retained collapse. All nine original features are invalid; original interiors and whether intersections are newly introduced have no trusted baseline.
- Every distinct-attribute feature pair has a nonempty intersection under both methods. Flood and surge include positive area. Landslide intersections have area zero; their complete component dimensions must be inventoried before treating them as boundary contacts. Source units are degrees and square degrees, not physical tolerances.
- The approved source registry is empty. Independent coverage/nodata, subtype applicability, alluvial value 4, SSA4 overview equivalence, boundary interpretation and final source/class/terms/GIS review remain unresolved.
- Source review, import, map generation, validation, publication and the resident client already exist and have synthetic verification. Import currently accepts self-contained GeoJSON/FlatGeobuf, rejects invalid geometry, and runs input through `ogr2ogr` JSON serialization. Phase 1 demonstrated coordinate rounding in GDAL's JSON formatter, including an observed flood coordinate even at 17 significant figures. Phase 2 needs a verified lossless path for its exports rather than assuming conversion preserves coordinates.

These are retained observations, not new tests run while drafting this spec. See [Phase 1 evidence](../../hazards/geometry-research.md), [pilot status](../../hazards/pilot-acceptance.md), [operations](../../hazards/operations.md) and the [release-verification continuation](../plans/2026-10-04-adya-release-verification-continuation.md).

## Approaches considered

| Approach | Consequence |
| --- | --- |
| Separate reviewed acceptance/export stage, then gated import | Recommended. Bind each decision and export to immutable Phase 1 evidence; retain source gates and reuse existing release tools. |
| Repair automatically inside the importer | Combines transformation and import approval, complicates provenance and risks changing geometry under an existing source identity. Excluded. |
| Wait for corrected publisher files | Appropriate if authoritative replacements appear. Their new bytes and metadata require new source identities and inspection; existing candidates need not be promoted. It does not provide the requested integration path for the retained packets. |

The selected design uses the first approach. It selects retained candidates; it does not rerun MakeValid during export or import.

## Architecture and responsibilities

```mermaid
flowchart TD
    A[Complete immutable Phase 1 packet] --> B[Acceptance worksheet and retained review evidence]
    B --> C{All selected source geometry decisions accepted?}
    C -->|No| D[Blocked report with exact reasons]
    C -->|Yes| E[Private lossless exports and lineage manifest]
    E --> F[Independent source, coverage and boundary approval]
    F --> G[Stream verified exports into immutable PostGIS candidate]
    G --> H[Generate maps under documented overlap rules]
    H --> I[Original-file GIS cases, decoded maps and delivery validation]
    I --> J[Separately authorized publication]
    J --> K[Existing resident map and assessment]
```

Keep five responsibilities separate:

1. Packet verification checks completed status, fixed research/non-approval flags, manifests, all retained file hashes, source identities, typed attributes, feature/piece accounting and comparison completeness. Read supplied paths through containment checks; reject mutation, symlink escapes and source/output overlap.
2. Review preparation creates a private worksheet and intersection inventory. It supplies observed facts, links and empty decision fields with `deferred` status. It never invents a reviewer, rationale, expected classification or evidence reference.
3. Export verifies actual reviewed decisions and retained supporting evidence, then writes selected candidates and lossless lineage into an exclusive new directory. It creates no approved source records or database release.
4. Registry/import integration binds a derived source record to the acceptance/export provenance and preserves selected coordinates, raw attributes and original FIDs during import. Existing source approvals remain required.
5. Map integration prevents rendering order from silently deciding conflicting classes. It applies documented source rules to display geometry or returns a precise blocker; assessment continues to use full source geometry.

## Acceptance input and authority

Use a strict versioned `geometry-acceptance-review` document. Reject unknown fields. It identifies the exact complete Phase 1 manifest by relative evidence path and SHA256, the original archive/member identities and the source/layer identities recorded in that packet. It contains exactly the packet's flood, landslide and surge selections; source IDs and FIDs come from the packet, not filename assumptions.

For each source, record one explicit method (`linework` or `structure`), a disposition (`accepted`, `rejected` or `deferred`), reviewer identity, review time, rationale and verified evidence references. An accepted source must contain a reviewed disposition and rationale for every original FID and every distinct-attribute pair. Pair decisions identify both methods' retained intersection artifacts and state whether the review preserves ambiguity, relies on an independently documented class rule, rejects the candidate, or defers the decision. No numeric tolerance, automatic severity priority or default method selection is supplied.

Reviewer evidence must address original geometry diagnostics, selected boundaries, holes/multipart behavior, raw contributing attributes and representative original-file cases. Every FID needs retained review evidence. Cross-class intersections need interior/contact observations appropriate to their actual geometry. Record coordinates, construction and observed contributing attributes; retain independently established expectations separately. Do not copy Phase 1 probes into an independent validation set or infer expected interiors from invalid originals. No appointed review or sign-off currently exists; preparation cannot manufacture it.

The initial eligibility profile is deliberately narrow: both methods completed; both full candidates are valid, nonempty 2D Polygon/MultiPolygon; polygon topology agrees; symmetric difference and added/missing boundary linework are empty; no nonempty lower-dimensional component is present. All accounting must match the authoritative typed attribute rows. Failure of any condition blocks export. Disagreement, collapse, boundary movement, other CRS/dimensions or other geometry types require a separately reviewed extension, not an override flag.

These mechanical conditions are necessary evidence, not sufficient human acceptance. A review may still reject or defer a mechanically eligible candidate. Human acceptance of geometry also does not approve coverage, class meaning, source terms or publication.

One chosen method applies to each complete source. Do not select methods per feature, mix pieces, discard components, dissolve class groups or edit coordinates to obtain agreement. Preserve all original features without an administrative filter.

## Private review outputs

Preparation produces a worksheet, a machine-readable inventory and a local escaped HTML report under an exclusive private run directory. Each pair's inventory retains source/layer/FIDs, raw typed groups, full intersection links for both methods, emptiness, component dimensions, counts, area/length units and recorded diagnostic locations. Shared lines/points are distinct from positive-area intersections; comparison failures remain failures rather than zero metrics.

Bound overview/detail panels and disclose every sample, local selection and omission. Link complete geometry. Use the Phase 1 report's offline behavior, system fonts, keyboard details/focus and desktop/mobile readability; do not add remote assets, live resident coordinates or a new app route. Every preparation output remains `not-approved` with `releaseEligible: false`.

The reviewed acceptance input is a separate document from the generated worksheet. Preserve the generated worksheet and research outputs. Supplied reviewed documents may be staged and hash-verified, but the command never fills or upgrades their decisions.

## Lossless export and lineage

Export only when all three source geometry decisions and their required per-feature/pair reviews are accepted. Otherwise exit nonzero with a private blocked report and no completed export manifest. Geometry acceptance does not waive remaining source gates.

Produce one self-contained GeoJSON sequence file (`.geojsonl`, one Feature per LF-terminated record, UTF-8) per selected source. Retain one Feature per original FID with the selected full Polygon/MultiPolygon, not one Feature per repair piece. Retain all piece lineage through a checksummed sidecar and references to the complete Phase 1 candidate/piece artifacts. Every exported Feature has its original FID as `id`, unchanged raw source fields in `properties`, and a separate foreign member `adyaGeometryProvenance` containing version, source/layer/FID, selected method and acceptance/research identity. Do not insert provenance fields into raw source properties or renumber FIDs.

Decode the authoritative typed attributes explicitly. Preserve string/null values and distinguish an unset field from a null field. The initial export profile supports scalar integer, real and string fields only; integers must be safely representable through the existing JavaScript/JSON/PostGIS attribute path, and real values must survive it exactly. Reject nonfinite numbers, signed-zero changes, unsafe integers or unsupported field types rather than coercing them. Retain original field type/subtype/width/precision and null/unset state in the lineage sidecar. The actual selected Batangas fields contain the observed scalar real values 1/2/3; do not turn that observation into an approved display mapping.

Write native coordinates with shortest round-trip float encoding and independently reload every Feature to verify exact coordinate/ISO-WKB preservation. Preserve the selected geometry and attributes without simplification, snapping, buffering, clipping, reprojection or repair. Retain source archive/member checksums, complete research manifest hash, selected candidate/attribute hashes, reviewed document/evidence hashes, current exporter/runtime identities and every export/lineage hash. Verify inputs again before finalization.

Stream files and process one original feature at a time. Memory scales with the largest original feature, not all nine features or 1.76 million pieces together. The Python exporter uses the verified local GDAL runtime; it can reuse the existing lossless serializer without modifying or regenerating Phase 1 artifacts. The importer does not require MakeValid or newly installed Python bindings in its existing Linux image.

Write a completed export manifest last. Keep timestamp/run directory metadata outside deterministic comparisons. Repeated exports of the same reviewed decisions and tools use separate directories and reproduce scientific artifact hashes. All export manifests retain `releaseEligible: false`; `geometryAccepted: true` means geometry review only. Earlier failed or blocked directories remain preserved.

## Registry and importer integration

Extend the strict source-record contract with optional `geometryProcessing` provenance for derived exports. Existing original-source records remain valid without it. For this export format it is mandatory and references verified acceptance, research, export and lineage evidence plus the original archive/member identities, selected method and exported data hash. Require the derived record's `sha256` to match the exported file. Preserve original publisher reference/version/date and terms; identify the derivative transformation separately. Use a new immutable dataset/component identity. Do not describe an export checksum as the original downloaded archive checksum.

Require all existing metadata, reuse, scenario, class mapping, subtype applicability, independent coverage/nodata and boundary evidence. Keep no-intersection and nodata rules explicit. Geometry acceptance never sets the source record's approval or supplies absent evidence. Source review must report geometry/provenance blockers alongside existing source blockers.

Add the `.geojsonl` path only for this verified provenance profile. Verify format/CRS, stage immutable bytes exclusively and stream Features directly into PostGIS without an intermediate GDAL JSON rewrite or reprojection. Require finite 2D EPSG:4326 coordinates, exact FID uniqueness/counts, raw attributes and matching provenance/lineage for every row. Staging and iteration must hash-check bytes and detect mutation. Keep generic GeoJSON/FlatGeobuf behavior under existing gates; raw ZIP/shapefile imports remain quarantined.

Refactor import reading/insertion enough to avoid retaining all source Features in memory. Validate staged inputs and the complete provenance inventory before database work; iterate immutable staged Features within the candidate transaction. Any late feature, attribute, identity, geometry or checksum failure rolls back the entire candidate. Existing PostGIS validity constraints, immutable accepted rows and all-three-hazard requirements remain enforced. Verify selected coordinates against stored binary geometry in actual integration tests; formatted `ST_AsGeoJSON` text is not a precision oracle.

Do not change the current-release pointer during review, export, import or map generation. Import acceptance is a private database state, not publication.

## Classification and map behavior

Retain `resolveComponent`'s existing behavior: unsupported values are unavailable; different contributing display classes without a verified rule return `ambiguous_overlap` and all contributing attributes. No-intersection remains unknown unless independently documented. Shared boundaries use the current exact spatial predicates; do not add an epsilon or shift the query point.

Before map generation, inspect mapped-class intersections within the reviewed display footprint (pilot boundary plus independently verified coverage). Treat positive-area intersections separately from shared lines/points and same-display-class intersections. SQL/geometry errors fail generation. Record the complete conflict inventory and the policy/evidence identities in the product report.

For positive-area conflicts within a source component, use only the existing evidence-backed `rules.overlapResolution.priority` when it covers every contributing class. Build display-only lower-priority geometry by subtracting higher-priority classified areas, retaining original feature IDs/attributes on surviving display parts. Full source assessment geometry and acceptance exports remain unchanged. The result must agree with the same documented priority used by point assessment. Do not discard positive-area differences using a percentage or tolerance.

Without such a rule, block map generation with source/component/class identities and retained conflict evidence. Do not make stacked colors imply a chosen class. Cross-component conflicts within a hazard remain blocked if the existing package aggregation cannot establish a single documented result; a per-component priority cannot authorize cross-component aggregation. This design adds no guessed priority, new hazard class, ambiguity overlay or resident UI redesign.

Shared contacts may retain the existing `ambiguous_overlap` point result when boundary ownership is undocumented. Adjacent class polygons remain source-backed display areas. Validation explicitly exercises the shared contact and both sides; rendered pixels do not define exact boundary ownership or source-resolution assessment.

Require map validation to retain policy/inventory hashes, inspect class behavior in positive-area conflicts and shared-boundary cases, decode every required product and inspect displayed edges/holes/coasts. Publication reconciles the verified acceptance/export/source/product/validation identities so changing a decision or rule requires new immutable records/products and revalidation.

## Scope boundaries and release dependencies

Included: resolution of Batangas source and geographic requirements through retained authoritative evidence; actual geometry and source review preparation; packet/review verification; dimension-aware intersection evidence; selected candidate export/lineage; strict derived provenance; streaming/lossless import; documented within-component display priority and conflict guards; synthetic regressions and real Batangas validation; resident browser verification; deployment handoff and operator documentation.

Excluded: automatically accepting the current candidates; guessing severity or scenario meanings; inventing coverage/nodata; nationwide alluvial/debris-flow repairs; administrative boundary repair; automatic source-record approval; new resident UI routes; live weather/warnings; unauthorized public deployment; accounts or saved locations; outreach and reviewer recruitment. Evidence-backed Batangas subtype applicability and scenario interpretation are included. Required runtime, operational, delivery and privacy checks reuse the existing release-verification continuation; passing those checks is part of the release target, not work that may be ignored because it lives in another plan.

## Batangas data and release work

Start with a consolidated release checklist using the retained source-coverage report, public verification findings, GIS packet, geometry comparison and operational evidence. For every open item, name the exact claim to establish, existing supporting files, missing evidence, next permitted action and resulting record or validation case. Reuse completed research and tests. Do not reacquire unchanged archives, repeat completed scientific runs or build another research interface without a specific gap that requires it.

Resolve the following work alongside the smallest necessary software changes:

1. **Source identity, meaning and terms.** Reconcile the retained original readmes, file attributes, pinned publisher code, catalog metadata and license notices. Use read-only public-document research when retained evidence is insufficient, preserving URLs, retrieval times and hashes. Produce reviewable source records with exact flood and surge scenarios, raw-value mappings, provenance, attribution and limitations. Keep the SSA4 archive/overview discrepancy explicit until authoritative evidence resolves its release implications; do not guess a height conversion.
2. **Coverage and nodata.** Locate or establish independently documented study extents and nodata behavior for each required component. Produce the evidence-backed coverage inputs and explicit no-intersection rules required by the existing contract. Never infer a safe classification from polygon absence. If the sources only justify a smaller area, prepare an explicit proposed pilot-scope amendment for user review; do not silently claim province-wide coverage or weaken the gates.
3. **Landslide applicability and aggregation.** Establish which source families are required for Batangas using authoritative coverage and applicability evidence. Resolve alluvial value 4 if that source is applicable. Produce a supported component inventory and aggregation behavior; neither invalid nationwide geometry nor a missing polygon proves inapplicability. Any required new repair policy is a separately reviewed extension and an outstanding dependency of this release.
4. **Boundary and geometry acceptance.** Reconcile the selected Batangas boundary's identity, dates, island/coastal behavior and permitted reuse. Prepare actual per-feature and per-pair geometry review evidence and original-file cases from the retained Phase 1 candidates. Obtain the required decisions from an authorized reviewer; do not write fictitious sign-off or label automated checks independent human review. No contacts or reviewer recruitment are authorized. If required reviewer evidence cannot be supplied under these constraints, identify that specific external dependency and the exact packet needing review.
5. **Actual release integration.** After the required decisions and source approvals exist, export the selected real candidates, create the derived approved records, import the complete Batangas candidate and generate all required products. Resolve positive-area display conflicts only from documented rules. Run original-file GIS cases, decoded-product checks, delivery and operational checks against this actual release, preserving immutable identities throughout.
6. **Resident verification and deployment handoff.** Exercise the real validated release in an isolated local or staging instance of the existing resident application. Verify visible flood, landslide and surge layers, legend meaning, point assessments, overlap/contact cases, holes, islands/coasts, uncovered areas and outside-Batangas behavior on desktop and mobile. Retain screenshots, release identities and observed results. Prepare the exact reviewed artifacts, configuration, publication/deployment procedure and rollback procedure before requesting any final deployment authorization.

Automation owns research, reproducible checks, artifact preparation and implementation. Source interpretation and actual acceptance require retained evidence and the reviewer authority required by the existing contracts. Planning approval does not create that authority. Where an external dependency prevents progress, finish every independent authorized task and report Phase 2 as incomplete with a concrete handoff for that dependency. Do not promise that every missing source fact can be found publicly.

| Real-release dependency | Current treatment |
| --- | --- |
| Invalid originals and no trusted interior baseline | Require retained actual geometry review; method agreement alone cannot accept them. |
| Raw-group intersections | Preserve every finding. Require reviewed dispositions; map generation blocks unresolved positive-area class conflicts. |
| Coverage/nodata | Require independent source evidence and geometry; never use colored-zone union or province name as a footprint. |
| Landslide families and alluvial value 4 | Keep applicability/aggregation/mapping unresolved until evidenced. No missing subtype is silently omitted. |
| SSA4 overview/distribution disagreement | Retain the supplied meaning and unresolved overview alignment; no guessed height conversion. |
| Administrative boundary and source terms/classes | Preserve their existing approval requirements. |
| Original cases and independent GIS review | Prepare the actual Batangas review packet and cases, then retain the required named independent review. Missing reviewer availability is an explicit external dependency; no reviewer is recruited by these tools. |
| Runtime, delivery, privacy, recovery and hosting | Require the existing operational/public-release checks and separate deployment authorization. |

The real workflow may initially stop at a deferred review or blocked source record. Preserve that result and continue resolving independent items on the Batangas checklist. A blocked release is an unfinished Phase 2 outcome, even when the underlying software behaves correctly.

## Verification and completion criteria

Node tests must cover strict decisions/provenance, wrong or mutated packet/evidence bytes, unsafe paths and existing destinations, omitted/duplicated FIDs or pair reviews, missing reviewer evidence, deferred/rejected selections, automatic approval attempts, late export failure, missing lineage, direct raw-archive import, and transaction rollback/current-pointer preservation.

Actual GDAL tests must cover per-pair dimensions, lines/points versus positive-area intersections, valid selected candidate retention, no dropped collapse or changed boundary, scalar typed attribute round trips, unsafe/unsupported values, full geometry/FID lineage and the observed flood-coordinate rounding regression. Missing bindings are an explicit blocker, not a passing skip.

Actual isolated GDAL/PostGIS integrations must import a synthetic reviewed export with all three hazards and independently reviewed synthetic coverage/boundary records. Compare binary geometry/coordinates, original IDs and raw attributes with the chosen export; prove no coordinate rewrite, source mutation, partial accepted transaction or current-pointer update. Keep synthetic markers so tests cannot authorize real publication.

Product tests must exercise no-rule positive-area conflicts (blocked), fully documented priority (matching assessment and decoded display), incomplete priority and cross-component conflicts (blocked), same-class overlaps, shared lines/points and both sides, clipped display geometry versus unmodified assessment geometry, and policy/hash mismatch at validation/publication. Retain separate tile edge/range and original-case review requirements.

Final verification includes targeted new checks, actual GDAL tests, relevant PostGIS/product integrations, `npm test`, lint and diff checks. Source-record/manifest changes that affect the resident client also require relevant browser/production fixture-isolation checks. Do not claim build or browser results from a prior run as new evidence.

The software milestone means the acceptance/export/import/map gates are implemented and verified, private artifacts preserve lineage and failures, and the Phase 1 input packets remain unchanged. It does not complete Phase 2.

Phase 2 completion requires approved real Batangas source and boundary records; retained actual geometry decisions and independent GIS review; evidence-backed coverage, nodata, subtype and scenario treatment; a complete imported release with validated products; passing required operational/delivery checks; and observed real hazard layers and matching assessments in the resident application on desktop and mobile. The deployment handoff must identify the exact release, artifacts, remaining deployment action and rollback procedure. Synthetic tests alone cannot satisfy these criteria. Public launch requires separate deployment authorization; until then, describe the result precisely as validated and ready to deploy, not publicly available.

## Proposed implementation boundaries and planning handoff

Keep modules focused: new acceptance contract/verification and review preparation; a new Python evidence/export worker using native GDAL; a Node acceptance/export orchestrator; a streaming reviewed-export reader for the existing importer; a small map-conflict/policy module for existing product generation; targeted source/validation/publication provenance extensions. Reuse existing hash/path helpers where their streaming and containment semantics fit. Do not modify Phase 1's scientific algorithms or recreate the resident interface.

Suggested task order: consolidate the Batangas release checklist and resolve retained-evidence gaps; acceptance contracts and actual review packet; selected lossless export and reproducibility; source/coverage/boundary decisions and registry/streaming import integration; map-policy enforcement and validation/publication binding; actual Batangas GIS/product/operational validation; resident browser verification and deployment handoff. The detailed implementation plan must name exact interfaces/files/tests after this spec is approved. Required human decisions and external evidence must appear as explicit dependencies of the release target, not be removed from Phase 2's completion criteria.

Spec self-review: this revised draft targets a real Batangas release, treats working tools as an intermediate milestone, and includes source-evidence resolution, actual-data validation and resident verification. It separates mechanical eligibility, human geometry acceptance, source approval and publication; preserves invalid-original limitations; avoids invented policies or reviewer authority; and reuses existing operational work. Unknown domain facts and unavailable independent review are explicit outstanding dependencies. No product code, dependencies, services, source approvals or production records were changed while writing it.
