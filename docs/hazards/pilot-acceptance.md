# Batangas pilot acceptance

The current task targets a **private local demo** under the [demo amendment](../superpowers/specs/2026-10-05-adya-private-demo-amendment.md). GIS sign-off is not a demo completion requirement. Automated geometry/import/map checks, attribution, permitted use and honest unknown/ambiguous outcomes remain required. See the [current checklist](batangas-release-checklist.md). The publication gates below apply to a future public release.

Status: **incomplete; publication blocked**. No real release, original hazard classifications, coverage assertion, scenario-height interpretation or license approval is supplied by this implementation.

Implemented software: source/evidence contracts and gates; offline import; indexed source-resolution PostGIS queries; independent coverage/nodata/ambiguity policy; immutable map generation/publication; same-origin API; pinned sessions/refresh; production fixture isolation; source details, retained map/panel interactions and grounded Scout. Synthetic fixtures test software behavior only.

| Required gate | Status |
| --- | --- |
| Three source approvals | Public collection downloads match all three mirror archives; original readmes/license and pinned NOAH field-mapping evidence retained. No approved records. All nine Batangas features are invalid and must be quarantined; corrected files or separately reviewed preprocessing required. Final source/class/terms review, overview scenario equivalence, subtype applicability and independent coverage/nodata unresolved. |
| Administrative boundary | Candidate HDX original archive and Batangas inspection export retained; eligibility/version/terms and independent review unresolved. |
| PostGIS/GDAL import integration | Native and Linux suites each pass 2/2, including immutable data, rollback and mismatched CRS rejection. Linux uses GDAL 3.6.2/PostGIS 3.5.2. |
| Original geographic cases and independent GIS | No real validation set or reviewer sign-off. |
| Real decoded products, clipping/edges/range delivery | Seven actual synthetic PMTiles archives generated/decoded and local Caddy delivery checked. Real-source products, clipping and independent GIS remain pending. |
| Hosting privacy and recovery | Local read-only role, coordinate-log probe and isolated database restore checked. Real-release recovery, external logging and public geocoder need review. |
| Real Batangas screenshots | Blocked until a reviewed source release exists. Synthetic screenshots are interface evidence only. |

See `source-coverage-report.md` and `operations.md`. No gate can be passed by relabeling a fixture or using a broad mirror license tag. Historical resident-interface verification stays demonstration evidence.

The [public source verification](public-source-verification.md) used anonymous public downloads and documentation only; no inquiries were sent. It established archive identity and additional source-document evidence, not an approved release. Original geometry remains unchanged. Nationwide alluvial value 4 and invalid debris-flow geometry also require resolution; partial inspection cannot establish subtype absence in Batangas.

Phase 1 [geometry candidate research](geometry-research.md) is implemented separately from the approved importer. Two separate single-worker original-file packets completed nine feature comparisons, 18 full candidates and raw-group overlap evidence. Independent verification on 2026-10-05 found all 112 deterministic artifact hashes identical and original archives unchanged. Earlier failed/incomplete attempts remain preserved. Candidate polygon agreement and unchanged boundary linework do not resolve the intersections or establish trusted interiors for invalid originals. Both packets remain unresolved/not-approved; there is no accepted repair, independent GIS review or release eligibility. No release-review requirement was waived, and no inquiry or recruitment occurred.

Final software commands/counts are recorded after fresh-context review. The execution ledger remains under `.superpowers/sdd/2026-10-04-adya-batangas-real-hazard-data/` while source/runtime checks are incomplete.

## Review and verification

One fresh-context review found six Important defects: incomplete validation expectations/product inventories, overlapping class predicates, duplicate map expression labels, artifact byte races, missing boundary identity checks and unverified multifile sidecars. Each received a failing regression test before its fix. Additional checks cover same-release dataset-version mismatch and cross-component palette/order conflicts. No Critical finding was established. The review's source-review command typo was corrected.

Software evidence: 52 unit checks; 18 development browser journeys (9 preserved resident regressions and 9 source-route/availability/archive/geolocation checks); 3 production checks including built asset fixture exclusion. Lint and production build pass. The build reports pre-existing large Three.js/MapLibre chunks; no performance acceptance on low-powered devices is claimed.

Synthetic PMTiles are decoded by the separate MVT decoder; browser archives support byte ranges. Synthetic desktop/mobile source screenshots were inspected under `.impeccable/review/`. They show unavailable basemap/text preservation and provenance wrapping, and are not representative Batangas source evidence. Real-release capture uses `scripts/capture-resident.mjs --base-url <url> --cases <reviewed-cases.json> --case <id> --output-root <directory>` via normal search, checks exact release/point, and rejects synthetic case sets.

The initial required PostGIS test failed because `TEST_DATABASE_URL` was absent; Docker import test failed because Docker was unavailable. Follow-up local provisioning supplied PostgreSQL 17.11/PostGIS 3.5.3 and complete GDAL 3.9.2: the actual integration suite now passes 2/2 and the application migration applies in an isolated schema. This exposed and fixed a WKT text-comparison defect; 60 unit checks and lint now pass. Integration inputs are synthetic, and no real `hazards:validate` command was run: there is no accepted ID or original-source case set to supply. Linux staging range/privacy/recovery checks remain required. [Local testing](local-testing.md) records this environment and [the GIS packet](gis-review-packet.md) prepares the independent review.

Subsequent Docker staging checks now pass: 60 Linux unit checks, 2 Linux integrations, actual Tippecanoe generation/separate decoding, local Caddy delivery, actual API permissions and isolated database restore. Development browser checks reran 18/18 and production checks 3/3; lint/build pass. See [Linux staging evidence](linux-staging-evidence.md) for observed versions and precise limits. Original hazard approvals and real-release verification remain blocked.
