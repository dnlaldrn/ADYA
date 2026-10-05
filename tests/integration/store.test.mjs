import { test } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
if (!process.env.TEST_DATABASE_URL) throw new Error('Required TEST_DATABASE_URL is absent; PostGIS integration is blocked');
test('actual PostGIS includes boundaries and rejects invalid geometry', async () => {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  try {
    const { rows } = await pool.query("SELECT ST_Covers(ST_GeomFromText('POLYGON((0 0,2 0,2 2,0 2,0 0),(0.5 0.5,0.5 1.5,1.5 1.5,1.5 0.5,0.5 0.5))',4326), ST_SetSRID(ST_MakePoint(0,1),4326)) AS boundary, ST_Covers(ST_GeomFromText('POLYGON((0 0,2 0,2 2,0 2,0 0),(0.5 0.5,0.5 1.5,1.5 1.5,1.5 0.5,0.5 0.5))',4326), ST_SetSRID(ST_MakePoint(1,1),4326)) AS hole, ST_IsValid(ST_GeomFromText('POLYGON((0 0,2 2,2 0,0 2,0 0))',4326)) AS valid");
    assert.deepEqual(rows[0], { boundary: true, hole: false, valid: false });
  } finally { await pool.end(); }
});
