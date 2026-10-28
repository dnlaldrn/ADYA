# Hazard release operations

Status: private Linux staging is running; public deployment remains blocked. Actual Linux GDAL/PostGIS integration and Tippecanoe generation/decoding pass with synthetic inputs. Caddy archive delivery, API permissions and an isolated database restore were exercised. See [Linux staging evidence](linux-staging-evidence.md) and [free local testing](local-testing.md). The source registry is deliberately empty. Do not publish from synthetic tests or fill missing metadata using mirror descriptions.

## Runtime and credentials

The technology choice and costs are recorded in `decisions/001-geospatial-runtime.md`. Node, PostGIS and Caddy images are pinned to registry manifest digests; Tippecanoe is pinned to commit `4f2621186acfec33b63ddf636f665623c0fef2dd`. GDAL/compiler packages currently come from Debian Bookworm repositories. Before release, lock their resolved versions or a reproducible snapshot, record the built importer image digest and actual GDAL/Tippecanoe versions, then rerun ingestion and product checks.

Copy `.env.example` to private `.env`; supply passwords and URL-encode password characters. `API_DATABASE_URL` uses read-only `adya_api` on container host `db`; `IMPORT_DATABASE_URL` uses the operator role. `DATABASE_URL` is the local API URL on localhost and must use `adya_api`. A local Node migration needs a localhost importer URL; Compose migrations use `db`. `TEST_DATABASE_URL` must target an isolated PostGIS test database.

The development image creates an administrative importer role. Keep it private. Public traffic reaches only the read-only API through Caddy. Compose ports bind localhost; HTTPS/public hosting, secrets and backup scheduling need a reviewed deployment.

```powershell
docker compose -f deploy/compose.yaml --env-file .env up -d db
docker compose -f deploy/compose.yaml --env-file .env --profile tools build importer
docker compose -f deploy/compose.yaml --env-file .env --profile tools run --rm importer node server/db/migrate.mjs
npm run build
docker compose -f deploy/compose.yaml --env-file .env up -d --build api gateway
```

The gateway serves the app, same-origin API and immutable artifacts at localhost:8080. Missing archives return file errors, never SPA HTML. Actual range/cache checks are required.

## Review, import and validate

Retain original files and file-specific publisher metadata/licenses under private `var/hazards/sources`. `data/hazards/registry/README.md` describes the evidence index and record contract. Human approval verifies publisher, terms, classifications/scenario, independent coverage/nodata, every landslide subtype's applicability, NOAH family alignment and administrative boundary. The CLI proves byte identity and required fields, not factual license/classification interpretation.

The records input is a JSON array of approved record paths. The placeholders below are operator-selected values, not actual accepted identifiers. Compose tools see `/workspace`; private sources/reports/products use mounted `var/hazards` paths.

```powershell
npm run hazards:review -- --record <record.json> --evidence-root <retained-source-root>
npm run hazards:import -- --release <new-id> --records <records.json> --source-root <retained-source-root> --output-root <private-import-root>
npm run hazards:tiles -- --release <accepted-id> --display-config <reviewed-display.json> --output-root <private-products-root>
npm run hazards:validate -- --release <accepted-id> --cases <reviewed-cases.json> --product-report <products.json> --report <private-report.json>
```

Display configuration maps each source component to `{reviewer,rationale,minzoom,maxzoom}`. Zoom decisions never alter assessment geometry. The importer rejects checksums, unknown classes, missing CRS/coverage and invalid polygons; it does not repair geometry or replace a current release.

The current importer accepts self-contained GeoJSON (`.geojson`/`.json`) and FlatGeobuf (`.fgb`) only. It stages the verified bytes privately before GDAL reads them. Raw shapefiles and archives stay quarantined until a reviewed archive/member inventory and immutable extraction workflow is added; a `.shp` checksum alone cannot protect `.dbf` attributes. Do not discard original downloaded archive checksums or conversion evidence when reviewing an export.

Validation supplies source hashes; named original-file points with all three expectations and contributing attributes; every documented class/subtype; boundaries/both sides/overlaps/holes/multipart/coastal/inland/outside cases; nodata evidence or documented absence; decoded samples for every product. Retain independent `gisReview`, `edgeReview` and staging HTTP `deliveryReview` evidence files/checksums. A declared flag alone is not an operational inspection. Synthetic mutations remain separate and cannot approve real publication.

Inspect each archive's staging response: Range returns 206 with correct Content-Range/bytes; cache policy is correct; missing archives return 404; no app HTML. Decode all products and inspect clipping/edges against original files. Rendered tiles do not prove source-resolution assessment.

## NOAH automated demo pipeline

Design: [NOAH hazard scenarios](../superpowers/specs/2026-10-28-noah-hazard-scenarios-design.md). This produces private demo records only (`usage: "demo"`, `releaseEligible: false`); public publication rejects them.

Use the HDX shapefile archive (GDAL 3.6.2 cannot read the HDX geodatabase). Multi-scenario hazards require `--defaults`; the importer never infers one. The current demo (`noah-batangas-20261028-v2`) passes `--scenarios flood-5yr,landslide,ssa1` to `noah-records.mjs` and `noah_cases.py`. NOAH records carry the Batangas boundary as coverage (cited to the NOAH metadata coverage statement) a `noIntersectionClass` rule of "Very low" and an `overlapResolution` priority of High > Medium > Low. Keep the official NOAH downloads under `var/hazards/sources/noah/` and the HDX admin boundary archive under `var/hazards/sources/noah/boundary/`. All commands run from the repository root; GDAL steps need the importer image (Docker).

```powershell
npm run hazards:noah-extract -- --downloads var/hazards/sources/noah --out var/hazards/sources/noah/extracted --provinces Batangas
npm run hazards:noah-prepare -- --inventory var/hazards/sources/noah/extracted/inventory.json --out var/hazards/sources/noah/prepared
npm run hazards:boundary-filter -- --archive var/hazards/sources/noah/boundary/phl_admin_boundaries.shp.zip --pcode PH04010 --out var/hazards/sources/noah/boundary/batangas.geojson
npm run hazards:noah-records -- --root var/hazards/sources/noah --out var/hazards/sources/noah/records --boundary var/hazards/sources/noah/boundary/batangas.geojson --boundary-archive var/hazards/sources/noah/boundary/phl_admin_boundaries.shp.zip --source-url https://drive.google.com/drive/folders/1ALE4-E9c-4AGjm1fqiPprWHrLUskeY9o --acquired-at <time> --boundary-source-url https://data.humdata.org/dataset/cod-ab-phl --boundary-acquired-at <time>
docker compose -f deploy/compose.yaml --env-file .env --profile tools run --rm importer python3 tools/hazards/noah_cases.py --prepared var/hazards/sources/noah/prepared --inventory var/hazards/sources/noah/extracted/inventory.json --boundary var/hazards/sources/noah/boundary/batangas.geojson --out var/hazards/sources/noah/cases.json
docker compose -f deploy/compose.yaml --env-file .env --profile tools run --rm -e NODE_OPTIONS=--max-old-space-size=5120 importer node tools/hazards/noah-demo.mjs --release <id> --records var/hazards/sources/noah/records/records.json --source-root var/hazards/sources/noah --output-root var/hazards/noah-demo --cases var/hazards/sources/noah/cases.json --defaults flood=flood-100yr,landslide=landslide,surge=ssa4
npm run build
npm run hazards:demo -- --runtime var/hazards/noah-demo/<id>/runtime.private.json --port 4180
```

`noah-demo.mjs` creates its own `adya_demo_<hex>` schema, imports, builds the map products, validates against the natively derived cases (`noah_cases.py`, OGR point-in-polygon on the prepared files) and writes the private runtime and read-only connection files. Pass `--schema <existing>` to rerun products and validation on an accepted import without re-importing. Use repository-relative paths so the same runtime works in the container and on the host. Extraction records the hash of every outer zip, inner zip and member, and stops if an extracted file changes. Preparation repairs only invalid features with GDAL `MakeValid` (`METHOD=STRUCTURE`), keeps polygon parts, and lists excluded FIDs; it rejects a source with a non-EPSG:4326 CRS, an unknown class field or a class value outside 1/2/3. Each (hazard, scenario) becomes its own package; the manifest nests scenarios under flood, landslide and surge with a default scenario. Repair is automated and not independently reviewed; coverage stays unknown; debris-flow and alluvial-fan archives are not imported.

Performance notes (Batangas, 2026-10-28): geometry preparation took 18 minutes; the import about 1.5 hours, dominated by the `CHECK(ST_IsValid(geom))` constraint on million-vertex polygons in PostGIS (GEOS 3.9); map products and validation about 25 minutes. The map overlap inventory intersects raw source polygons with a bounding-box prefilter and clips only the area overlap to the boundary; line/point contacts are kept unclipped because clipping 100k-part contact collections takes hours on GEOS 3.9 and contacts never mask the display.

## Publication, recovery and privacy

The current Batangas work is a private local demo. Its [demo amendment](../superpowers/specs/2026-10-05-adya-private-demo-amendment.md) removes independent GIS sign-off from demo completion, while retaining automated verification, attribution and permitted-use checks. Demo contexts and records are rejected by public publication. The publication procedure below is for a future public release.

Publication requires accepted context, matching hashes, a passing real-source report, independent GIS evidence and staging range checks. All three hazards are required. Keep validated private products unchanged until publication.

```powershell
npm run hazards:publish -- --release <accepted-id> --validation-report <passing-report.json> --product-report <products.json> --published-root /workspace/var/hazards/published
```

Use this only after operator review and deployment authorization. Artifacts assemble in a private sibling directory and rename together. Database publication/current pointer share a transaction and advisory lock. A copy failure exposes no partial release. A commit failure may leave a complete immutable directory; identical-byte retries reuse it. Never overwrite artifacts. An older candidate cannot replace a newer current release.

Retain old rows, geometry and products for pinned clients. Emergency recovery verifies an older published manifest/archive hashes, then changes only `current_release` in a reviewed transaction under the same advisory lock. Record an actual update warning; do not invent expiry periods. Back up with `pg_dump` plus separate source/evidence/product files. Restore into isolated PostGIS and verify old-release queries/archive hashes. These operations have not been exercised locally.

Coordinates travel in assessment JSON bodies and are processed transiently. The API logger permits fixed events and non-location IDs, never bodies/addresses/raw exceptions. Compose disables PostgreSQL statement/error parameter logging; Caddy has no access logs. Audit hosting/proxies/tracing/crash reporting independently. Public Nominatim access, rate limits, terms and address-query privacy remain a separate production blocker.

Operator reports may contain original attributes and public validation coordinates. Keep them private and distinct from resident requests. No accounts, saved locations or resident history are implemented.
