export function createStore(pool) {
  async function published(releaseId) {
    const { rows } = await pool.query(
      "SELECT manifest FROM hazard_releases WHERE release_id=$1 AND status='published'",
      [releaseId],
    );
    return rows[0]?.manifest ?? null;
  }
  async function matches(table, point, releaseId, componentId) {
    const { rows } = await pool.query(
      `SELECT g.feature_id${table === "hazard_features" ? ",g.attributes" : ""} FROM ${table} g JOIN release_components rc USING(component_id) WHERE rc.release_id=$1 AND g.component_id=$2 AND ST_Intersects(g.geom,ST_SetSRID(ST_MakePoint($3,$4),4326))`,
      [releaseId, componentId, point.longitude, point.latitude],
    );
    return rows;
  }
  return {
    getPublishedRelease: published,
    async getCurrentRelease() {
      const { rows } = await pool.query(
        "SELECT r.manifest FROM current_release c JOIN hazard_releases r USING(release_id) WHERE r.status='published'",
      );
      return rows[0]?.manifest ?? null;
    },
    async getReleaseContext(releaseId, statuses = ["published"]) {
      const { rows } = await pool.query(
        "SELECT context FROM hazard_releases WHERE release_id=$1 AND status=ANY($2::text[])",
        [releaseId, statuses],
      );
      return rows[0]?.context ?? null;
    },
    async isEligible(point, boundaryId) {
      const { rows } = await pool.query(
        "SELECT ST_Covers(geom,ST_SetSRID(ST_MakePoint($2,$3),4326)) AS eligible FROM pilot_boundaries WHERE boundary_id=$1",
        [boundaryId, point.longitude, point.latitude],
      );
      if (typeof rows[0]?.eligible !== "boolean")
        throw new Error("Verified pilot boundary unavailable");
      return rows[0].eligible;
    },
    async queryComponent(point, releaseId, componentId) {
      const [coverage, nodata, features] = await Promise.all([
        matches("coverage_areas", point, releaseId, componentId),
        matches("nodata_areas", point, releaseId, componentId),
        matches("hazard_features", point, releaseId, componentId),
      ]);
      return {
        coverage: coverage.length > 0,
        nodata: nodata.length > 0,
        features,
      };
    },
    pool,
  };
}
