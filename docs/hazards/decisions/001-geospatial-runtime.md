# Geospatial runtime decision

Date: 2026-10-04. Status: accepted for implementation under the approved Batangas specification and plan; deployment remains unverified.

## Requirements and inspected architecture

The specification requires indexed source-resolution polygon queries, boundary-inclusive eligibility, separate coverage/nodata geometry, immutable multi-hazard releases, atomic publication, and matching browser-efficient display products. The existing application is React/Vite, JavaScript ESM, MapLibre, Three.js and Node tests. It has no backend/database/provider abstraction or production hosting configuration.

Node 24 is installed. Docker, PostgreSQL client/server, GDAL and Tippecanoe are not on PATH; WSL reports no installed distribution. A geospatial execution environment must be supplied before actual integration tests or imports can pass. Do not replace geometry with an in-memory approximation to hide this prerequisite.

## Options and decision

| Option | Fit and consequences |
| --- | --- |
| Browser GeoJSON and point-in-polygon | Rejected: violates server-side indexed assessment, downloads source geometry to residents and encourages classification from displayed geometry. |
| SQLite/SpatiaLite | Could serve a small read-only pilot with indexed geometry; introduces native extension/tooling on Windows and an extra publication/concurrency model. No existing SQLite architecture makes it a better fit here. |
| PostGIS | Selected: indexed exact geometry predicates, CRS/validity checks and transactional immutable releases directly satisfy the specification. Costs a separate service, backup/migration operations and Linux/container provisioning. |
| Node HTTP versus Python/FastAPI | Select Node native HTTP with pg: matches repository ESM/tests and keeps shared contracts in one language; no Python service/framework required. GDAL handles geospatial conversion offline. |
| Dynamic database tiles versus immutable archives | Select PMTiles: existing MapLibre can consume versioned static products; browser rendering remains independent of assessment and database availability. Requires HTTP range support and separate display validation. |

Use geometry EPSG:4326 (longitude, latitude), ST_Covers for administrative/coverage checks and ST_Intersects for classified features. Both predicates include boundaries and support index-aware filtering; use valid geometry, not geography tolerance. Source-resolution assessment geometry is never simplified. [PostGIS predicates](https://postgis.net/docs/ST_Intersects.html), [ST_Covers](https://www.postgis.net/docs/manual-3.5/en/ST_Covers.html).

Use offline GDAL vector ingestion and Tippecanoe PMTiles products; unknown/unsupported input formats and invalid geometry are quarantined, not auto-repaired or substituted. [GDAL ogr2ogr](https://gdal.org/en/stable/programs/ogr2ogr.html), [Tippecanoe](https://github.com/felt/tippecanoe), [MapLibre PMTiles](https://docs.protomaps.com/pmtiles/maplibre).

Linux containers isolate the toolchain; Caddy serves the client and immutable archives, proxies the API, and does not record resident request bodies or precise locations. No hosting account/provider is assumed. Exact tool revisions must be locked and verified on a functioning runtime; untested image tags are not evidence of a validated installation.

## Publication and source evidence

All three hazards and a verified Batangas boundary must pass evidence/import/product/GIS gates. No source classifications, scenario meaning, resolution, publisher dates, coverage or licenses are invented. The registry is empty until file-specific evidence exists. The initial service can correctly return release_unavailable; that does not make the real-data pilot complete.

Keep resident HTTP restricted to published releases. An internal offline candidate assessment entry point applies exactly the same policy before publication, avoiding a validate-before-publish dependency cycle. Published source geometry and map artifacts remain immutable for pinned sessions.

## Workspace ruling

Continue in the existing yrish-feature checkout, preserving the user's uncommitted resident interface/specification context and earlier in-place workflow. No merge, push, reset or unrelated staging. Task checkpoints are recorded in a plan-specific ledger; no automatic commit of the user's pre-existing changes. Cost: less isolation than a fresh worktree, mitigated with scoped edits, baseline tests and recorded file inventory.
