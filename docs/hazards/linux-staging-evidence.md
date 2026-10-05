# Private Linux staging evidence

Date: 2026-10-04 (Asia/Taipei). Public release remains blocked. These runtime checks use synthetic hazard geometry; no original dataset or boundary approval is implied.

## Running environment

Docker Desktop runs the Linux PostGIS, API and Caddy services. The app is at `http://localhost:8080`, the API at `127.0.0.1:3001`, and the database at `127.0.0.1:5433`. Windows PostgreSQL already occupies 5432. Container-to-container PostgreSQL connections use `db:5432`. All published ports bind loopback.

The staging `adya` database was migrated, including provisioning the read-only `adya_api` role. `adya_linux_test` and `adya_linux_restore` are separate test databases. The staging release table contains zero published releases. A temporary generated archive was used for Caddy probes and then removed; it was never a published hazard release.

| Component | Observed version or identity |
| --- | --- |
| Docker Engine / Compose | 29.8.1 / 5.5.1 |
| Node in importer | 24.21.0 |
| PostgreSQL in pinned PostGIS image | 17.5 |
| PostGIS in pinned image | 3.5.2 |
| GDAL in importer | 3.6.2; Debian `3.6.2+dfsg-1+b2` |
| Tippecanoe | 2.82.0, build commit `4f2621186acfec33b63ddf636f665623c0fef2dd` |
| Importer local image identity | `sha256:14801d56e26d195312df870d05333335c87ea334203431f9932931e2014e943f` |
| API local image identity | `sha256:ece1e447ba4069de12ab2ff77ac79b536d63c1849a8d5935422fa7258a35a3b6` |

Base image manifests and Tippecanoe commit are pinned in the Dockerfiles/Compose. The complete resolved Debian package inventory is retained privately in `var/hazards/linux-staging/debian-packages.lock`; npm uses `package-lock.json`. This records the tested image, but future clean Docker builds still use mutable Debian repositories. A repository snapshot or equivalent immutable package acquisition remains required before claiming reproducible clean builds for release.

The tested importer image was also saved privately as `var/hazards/linux-staging/importer-image.tar` and successfully loaded back into Docker. Its archive SHA256 is `8e6e1f5ad8bca5719126644d437a81ab3ba9d4dc3293506dea0599af9f0fc81e`. `docker image load --input var/hazards/linux-staging/importer-image.tar` restores this exact tested runtime without resolving Debian packages again. This does not establish a reproducible future source rebuild.

## Verified results

| Check | Result and scope |
| --- | --- |
| Unit checks on Windows and in Linux importer | 60/60 on each platform |
| Actual Linux GDAL/PostGIS integration | 2/2: conversion, boundary/hole/validity, assessments, immutable geometry, rollback and mismatched CRS rejection |
| Actual Tippecanoe generation | Seven PMTiles v3 archives: three hazard, three coverage and one boundary; each independently decoded, hazard attributes checked and hashes matched |
| Development browser checks | 18/18; synthetic resident journeys |
| Production browser checks | 3/3, including fixture asset exclusion and ignoring demo query even when built in demo mode |
| Actual staging browser | Additional Chrome check against Caddy on localhost:8080: demo query ignored, actual API returns 503, all three hazards unavailable and retry visible. Search response mocked and basemap blocked; external services remain unverified. |
| Lint / production build | Pass; existing large Three.js/MapLibre chunks still require slower-device performance review |
| Staging app/API | Production HTML 200; current-release API 503 `release_unavailable` |
| Caddy archive delivery | Exact full bytes; Range 206 with exact Content-Range/bytes; immutable one-year cache policy; missing archive 404 without SPA HTML |
| API credentials | Actual `adya_api` SELECT succeeds; INSERT and schema CREATE denied; no superuser/create-role/create-database privileges |
| Privacy probe | Unavailable assessment response omits submitted coordinates; exact coordinate probe absent from API/gateway container logs |
| Database restore | `pg_dump -Fc` of isolated test database restored with `pg_restore --exit-on-error` into a second database; retained geometry `POINT(1 1)`, SRID 4326, PostGIS 3.5.2 |
| Original evidence and product file restore | 66 files copied to a private backup and restored to a separate directory; all source/backup/restored SHA256 values match. Includes unapproved original research evidence and synthetic generated products; copies are on the same drive and provide no disk-failure protection. |

Private scripts and reports are retained under `var/hazards/linux-staging/`: `smoke.test.mjs`, `product-evidence.json`, `check-operations.mjs`, `operations-evidence.json`, package inventory, logs and `adya-linux-test.dump`. The database dump SHA256 is `83a898040c2fdc35a612077170716aa250a3a9f0cc58fb53a8b83f5d221f770e`. These artifacts remain ignored by Git. The map smoke uses a disposable schema in the isolated database and cannot approve publication.

File restore evidence is retained in `file-backup-restore-evidence.json`, with private copies under `file-backup/` and `file-restore/`. Original archives remain unapproved; backing them up does not change their status.

The manual native test instructions now preserve PATH, GDAL_DATA, PROJ_DATA and TEST_DATABASE_URL through try/finally, including failure paths. This resolves the deferred instruction issue without changing hazard software.

## Remaining checklist gates

Publisher/GIS review must resolve file-specific terms, classification meanings, landslide LH/HAZ and subtypes, surge SSA4 scenario, independent coverage/nodata and administrative boundary. The [review packet](gis-review-packet.md) retains original file observations and the unsent inquiry. No publisher or GIS reviewer was contacted by this work.

No accepted real release exists, so real imports, original-data QGIS comparisons, independent test cases, real resident journeys, release-specific recovery and final performance acceptance remain pending. Failed publication/rollback has software test evidence; an actual real-release failover exercise remains pending. The local privacy probe does not certify external map/geocoding services or future hosting logs.

HTTPS, production secrets/monitoring/scheduled backups, geocoding access/limits/attribution/privacy, hosting selection and public deployment remain pending. User authorization and a complete evidence review are required for public deployment.
