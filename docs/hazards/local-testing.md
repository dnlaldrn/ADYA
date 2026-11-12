# Free local testing

Date: 2026-10-04. This is a private testing setup, not a public release.

Updated 2026-10-05: the current task is the [source-backed private Batangas demo](batangas-release-verification.md). GIS sign-off is excluded from demo completion. The older public-release next steps below are historical; the [demo amendment](../superpowers/specs/2026-10-05-adya-private-demo-amendment.md) supplies the active requirements.

We will test on this PC before choosing or paying for hosting. A staging environment is a private copy of ADYA used to check the app, database and map delivery together. No cloud account, domain or paid server is needed for this phase.

## What is available now

Portable PostgreSQL 17.11 and PostGIS 3.5.3 have been unpacked under ignored `var/hazards/tools/native/pgsql`. The database listens only on `127.0.0.1:54329`, uses password authentication, and has an isolated `adya_test` database. No Windows service or global PATH change was made. Credentials are in ignored private files; do not share the `var/hazards/tools/native` folder.

The actual PostGIS test passed for an exact polygon edge, a hole and an invalid polygon. The application migration also applied successfully in a temporary isolated schema. These checks do not establish original hazard accuracy or a passing complete import.

GDAL 3.9.2 `ogrinfo` opens the original landslide file and confirms the field `LH`. The initial PostGIS bundle lacks `gdalsrsinfo`; a separately downloaded OSGeo4W utility proved incompatible and was not used for validation. A complete conda-forge GDAL 3.9.2 environment is now installed privately under `var/hazards/tools/gdal-env`, using workspace-contained micromamba without shell initialization. Its explicit package/version/URL lock is retained at `var/hazards/tools/gdal-win64-explicit.lock`.

The actual GDAL/PostGIS integration suite now passes 2/2. It covers source conversion, interior/edge/outside assessment, immutable geometry, failed-import rollback and rejection of a genuinely mismatched CRS. The first run exposed equivalent WGS 84 WKT descriptions being compared as text; the fix accepts a fallback only when GDAL identifies one matching EPSG code at full confidence. These are synthetic integration inputs exercising actual geospatial tools, not real-source approval.

Docker Desktop now runs Linux containers successfully. The private PostGIS/API/Caddy staging stack is available at `http://localhost:8080`. The existing Windows PostgreSQL process uses port 5432, so Compose binds its database to `127.0.0.1:5433`; the local `.env` DATABASE_URL matches that port. Container URLs continue using `db:5432`. No firmware or system-feature change was performed by the agent. See [Linux staging evidence](linux-staging-evidence.md) for actual versions, tests and remaining gates.

## Repeat the database check

Run from the repository root. The commands keep the database password out of terminal output.

```powershell
$nativeRoot = (Resolve-Path 'var/hazards/tools/native').Path
$pgCtl = Join-Path $nativeRoot 'pgsql/bin/pg_ctl.exe'
& $pgCtl status -D (Join-Path $nativeRoot 'data')
# If stopped, start the local helper in a hidden window:
Start-Process -FilePath $pgCtl -ArgumentList @('start', '-D', ('"' + (Join-Path $nativeRoot 'data') + '"'), '-l', ('"' + (Join-Path $nativeRoot 'postgres.log') + '"')) -WindowStyle Hidden -Wait
$savedEnvironment = @{}
foreach ($name in @('PATH', 'TEST_DATABASE_URL', 'GDAL_DATA', 'PROJ_DATA')) {
  $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
try {
  $connection = Get-Content (Join-Path $nativeRoot 'connection.private.json') -Raw | ConvertFrom-Json
  $passwordEncoded = [Uri]::EscapeDataString($connection.password)
  $env:TEST_DATABASE_URL = "postgresql://$($connection.user):${passwordEncoded}@$($connection.host):$($connection.port)/$($connection.database)"
  npm run test:db
  if ($LASTEXITCODE -ne 0) { throw 'PostGIS test failed' }
  $gdalRoot = (Resolve-Path 'var/hazards/tools/gdal-env').Path
  $env:PATH = (Join-Path $gdalRoot 'Library/bin') + ';' + $env:PATH
  $env:GDAL_DATA = Join-Path $gdalRoot 'Library/share/gdal'
  $env:PROJ_DATA = Join-Path $gdalRoot 'Library/share/proj'
  node --test tests/integration/*.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'GDAL/PostGIS integration failed' }
} finally {
  foreach ($name in $savedEnvironment.Keys) {
    [Environment]::SetEnvironmentVariable($name, $savedEnvironment[$name], 'Process')
  }
}
# Stop the private test database when finished:
& $pgCtl stop -m fast -D (Join-Path $nativeRoot 'data')
```

The start command is only needed when the status command says the server is stopped. Do not run imports against any existing personal or production database.

## Release sequence

1. Resolve the file-specific source questions in [the review packet](gis-review-packet.md), including independent coverage and landslide applicability.
2. Retain the tested Linux runtime and package inventory; lock immutable package acquisition for future source rebuilds. Actual map generation and private Linux staging now have synthetic test evidence.
3. Generate real map archives and verify them against original geometry in an independent GIS viewer.
4. Exercise local same-origin staging: API, range delivery, failed publication, privacy, backups and restore.
5. Review the resulting evidence before selecting public hosting and authorizing deployment.

The application should continue reporting an unavailable release until its real-data gates pass.
## Private source-backed Batangas demo

The current demo completion criteria are in the [demo amendment](../superpowers/specs/2026-10-05-adya-private-demo-amendment.md). GIS sign-off is excluded; automated checks, attribution, permitted use and unknown/ambiguous outcomes remain required. See [actual verification and local commands](batangas-release-verification.md).

1. Start the local database (PowerShell, skip if the status says it's already running)
$nativeRoot = (Resolve-Path 'var/hazards/tools/native').Path

$pgCtl = Join-Path $nativeRoot 'pgsql/bin/pg_ctl.exe'
& $pgCtl status -D (Join-Path $nativeRoot 'data')
If it's stopped, start it:
Start-Process -FilePath $pgCtl -ArgumentList @('start', '-D', ('"' + (Join-Path $nativeRoot 'data') + '"'), '-l', ('"' + (Join-Path $nativeRoot 'postgres.log') + '"')) -WindowStyle Hidden -Wait

2. Start the hazard server (its own terminal, leave it open)
npm run hazards:demo -- --runtime var/hazards/noah-demo/noah-batangas-20261028-v2/runtime.private.json --port 4180
It's ready when it prints Private Batangas demo: http://127.0.0.1:4180.

3. Start the app (a second terminal)

Two Vite servers are already on port 5173, so clear them first. PID 14920 may be the one you started, and stopping it is fine because the next command starts a fresh one:
Stop-Process -Id 12488,14920
npm run dev

4. Open the app at http://localhost:5173. The address also works with these endings:
- /?live shows live weather.
- /?demo shows sample data, but only if you start with npm run dev:demo instead of npm run dev.