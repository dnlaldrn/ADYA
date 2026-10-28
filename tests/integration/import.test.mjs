import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { syntheticSource } from '../helpers/hazard-fixtures.mjs';
import { sha256 } from '../../tools/hazards/files.mjs';
import { importCandidate, runTool } from '../../tools/hazards/import-release.mjs';
import { createStore } from '../../server/hazards/store.mjs';
import { assessReleasePoint, assessPoint } from '../../server/hazards/assess.mjs';
import { flatScenarios } from '../../shared/hazard-contract.mjs';
if(!process.env.TEST_DATABASE_URL)throw new Error('Required TEST_DATABASE_URL absent; actual GDAL/PostGIS import verification blocked');
test('actual GDAL/PostGIS import, frozen geometry and failed-import rollback',async()=>{
 await runTool('ogr2ogr',['--version']);await runTool('gdalsrsinfo',['--version']);
 const root=await mkdtemp(path.join(os.tmpdir(),'adya-gis-')),schema=`adya_test_${randomBytes(8).toString('hex')}`;
 const admin=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});let pool;
 try {
  assert.equal((await admin.query("SELECT 1 FROM pg_extension WHERE extname='postgis'")).rowCount,1,'PostGIS must exist in the isolated test DB');
  await admin.query(`CREATE SCHEMA ${schema}`);pool=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL,options:`-c search_path=${schema},public`});
  await pool.query(await readFile(new URL('../../server/db/migrations/001-hazard-releases.sql',import.meta.url),'utf8'));
  const store=createStore(pool),doc=Buffer.from('Synthetic integration evidence only');await writeFile(path.join(root,'doc'),doc);
  await writeFile(path.join(root,'evidence.json'),JSON.stringify([{id:'synthetic-document',path:'doc',sha256:sha256(doc)}]));
  const geometry={type:'Polygon',coordinates:[[[0,0],[2,0],[2,2],[0,2],[0,0]]]};
  const bytes=Buffer.from(JSON.stringify({type:'FeatureCollection',features:[{type:'Feature',properties:{code:'A'},geometry}]}));
  await writeFile(path.join(root,'coverage.geojson'),bytes);const records=[];
  for(const kind of ['flood','landslide','surge','boundary']){
   const file=`${kind}.geojson`;await writeFile(path.join(root,file),bytes);
   const record=syntheticSource({kind:kind==='boundary'?'boundary':'hazard',hazardId:kind==='boundary'?null:kind,componentId:`test-${kind}`,datasetId:`test-${kind}`,sourceFile:file,sha256:sha256(bytes),layerFamily:kind==='flood'?'ph_fh_100yr':kind==='surge'?'ph_ssh_ssa4':'synthetic-family',coverage:kind==='boundary'?null:{file:'coverage.geojson',sha256:sha256(bytes),crs:'EPSG:4326',evidenceRefs:['synthetic-document']},scenario:kind==='boundary'?null:syntheticSource().scenario,classMapping:kind==='boundary'?[]:syntheticSource().classMapping});
   const filePath=path.join(root,`${kind}.json`);await writeFile(filePath,JSON.stringify(record));records.push(filePath);
  }
  const options={releaseId:'test-release',recordPaths:records,sourceRoot:root,outputRoot:path.join(root,'imports')};
  const imported=await importCandidate(options,{store});assert.equal(imported.status,'accepted',JSON.stringify(imported.blockers));
  const context=await store.getReleaseContext('test-release',['accepted']);
  assert.ok(flatScenarios((await assessReleasePoint({latitude:0.5,longitude:0.5},context,{store})).hazards).every(h=>h.classification==='Synthetic A'));
  assert.ok(flatScenarios((await assessReleasePoint({latitude:1,longitude:0},context,{store})).hazards).every(h=>h.state==='available'));
  assert.ok(flatScenarios((await assessReleasePoint({latitude:3,longitude:3},context,{store})).hazards).every(h=>h.reason==='outside_pilot'));
  await assert.rejects(assessPoint({latitude:0.5,longitude:0.5,releaseId:'test-release'},{store}),/unavailable/);
  await assert.rejects(pool.query("INSERT INTO hazard_features(component_id,feature_id,attributes,geom) SELECT component_id,'late',attributes,geom FROM hazard_features LIMIT 1"),/frozen/);
  await assert.rejects(pool.query("UPDATE hazard_features SET attributes='{}'"),/Immutable/);
  await assert.rejects(pool.query('DELETE FROM pilot_boundaries'),/Immutable/);
  const current=await store.getCurrentRelease();assert.equal((await importCandidate(options,{store})).status,'quarantined');
  assert.deepEqual(await store.getCurrentRelease(),current);assert.equal((await pool.query('SELECT count(*)::int AS count FROM hazard_releases')).rows[0].count,1);
  const wrongCrs=JSON.parse(await readFile(records[0],'utf8'));wrongCrs.crs='EPSG:3857';
  await writeFile(records[0],JSON.stringify(wrongCrs));
  const rejected=await importCandidate({...options,releaseId:'wrong-crs'},{store});
  assert.equal(rejected.status,'quarantined');assert.match(rejected.blockers.join(' '),/CRS/);
  assert.equal((await pool.query("SELECT 1 FROM hazard_releases WHERE release_id='wrong-crs'")).rowCount,0);
  assert.deepEqual(await store.getCurrentRelease(),current);
 }finally{
  await pool?.end();if(/^adya_test_[a-f0-9]{16}$/.test(schema))await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await admin.end();await rm(root,{recursive:true,force:true});
 }
});
