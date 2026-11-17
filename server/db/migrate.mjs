import { readFile } from "node:fs/promises";
import { createPool } from "./pool.mjs";
const pool = createPool(process.env.IMPORT_DATABASE_URL);
try {
  await pool.query(
    await readFile(
      new URL("./migrations/001-hazard-releases.sql", import.meta.url),
      "utf8",
    ),
  );
  await pool.query(
    await readFile(
      new URL("./migrations/002-lpa-alerts.sql", import.meta.url),
      "utf8",
    ),
  );
  if (!process.env.API_DATABASE_PASSWORD)
    throw new Error(
      "API_DATABASE_PASSWORD is required to provision the read-only API role",
    );
  await pool.query(
    "DO $$ BEGIN IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='adya_api') THEN CREATE ROLE adya_api LOGIN; END IF; END $$",
  );
  const { rows } = await pool.query(
    "SELECT format('ALTER ROLE adya_api PASSWORD %L', $1::text) AS sql",
    [process.env.API_DATABASE_PASSWORD],
  );
  await pool.query(rows[0].sql);
  await pool.query(
    "GRANT USAGE ON SCHEMA public TO adya_api; GRANT SELECT ON ALL TABLES IN SCHEMA public TO adya_api; REVOKE CREATE ON SCHEMA public FROM PUBLIC; GRANT SELECT, INSERT, UPDATE, DELETE ON email_subscribers, email_codes, lpa_state TO adya_api",
  );
  console.log("Hazard migration and read-only API role applied.");
} catch {
  console.error(
    "Hazard migration failed; verify database/runtime and role configuration.",
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
