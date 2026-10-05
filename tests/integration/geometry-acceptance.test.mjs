import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import pg from 'pg';
import { syntheticDerivedRecords } from '../helpers/geometry-acceptance-fixtures.mjs';
import { syntheticSource } from '../helpers/hazard-fixtures.mjs';
import { sha256 } from '../../tools/hazards/files.mjs';
import { importCandidate, runTool } from '../../tools/hazards/import-release.mjs';
import { createStore } from '../../server/hazards/store.mjs';
import { stageVector,iterateStagedVector } from '../../tools/hazards/vector-reader.mjs';
if(!process.env.TEST_DATABASE_URL)throw Error('Required isolated TEST_DATABASE_URL missing; derived import verification blocked');

test('actual PostGIS retains selected binary geometry/FIDs/raw properties and rolls back late faults',async()=>{
  const schema='adya_test_'+randomBytes(8).toString('hex'),admin=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});let pool;
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);pool=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL,options:`-c search_path=${schema},public`});
    await pool.query(await readFile(new URL('../../server/db/migrations/001-hazard-releases.sql',import.meta.url),'utf8'));
    const f=await syntheticDerivedRecords(),store=createStore(pool),doc=Buffer.from('Independent synthetic coverage and boundary evidence only');await writeFile(path.join(f.root,'doc'),doc);await writeFile(path.join(f.root,'evidence.json'),JSON.stringify([{id:'synthetic-document',path:'doc',sha256:sha256(doc)}]));
    const precise={type:'Polygon',coordinates:[[[120.58984285100018,13.614619600000095],[122,13.614619600000095],[122,14],[120.58984285100018,13.614619600000095]]]},preciseBytes=JSON.stringify({type:'FeatureCollection',features:[{type:'Feature',geometry:precise,properties:{}}]});await writeFile(path.join(f.root,'precise-boundary.geojson'),preciseBytes);
    const vector=await stageVector({file:'precise-boundary.geojson',sha256:sha256(preciseBytes),crs:'EPSG:4326'},{sourceRoot:f.root,directory:path.join(f.root,'precision-stage'),record:{usage:'demo',kind:'boundary'},runTool});for await(const feature of iterateStagedVector(vector)){assert.equal((await pool.query('SELECT ST_AsBinary(ST_GeomFromGeoJSON($1))=ST_AsBinary(ST_GeomFromGeoJSON($2)) AS exact',[JSON.stringify(precise),JSON.stringify(feature.geometry)])).rows[0].exact,true,'Demo boundary conversion must preserve source doubles');}
    const footprint={type:'FeatureCollection',features:[{type:'Feature',id:'independent',properties:{},geometry:{type:'Polygon',coordinates:[[[120,12],[123,12],[123,16],[120,16],[120,12]]]}}]},bytes=JSON.stringify(footprint);await writeFile(path.join(f.root,'footprint.geojson'),bytes);
    const records=f.records.map(record=>({...record,coverage:{file:'footprint.geojson',sha256:sha256(bytes),crs:'EPSG:4326',evidenceRefs:['synthetic-document']}}));
    records.push(syntheticSource({kind:'boundary',hazardId:null,componentId:'independent-boundary',datasetId:'independent-boundary',sourceFile:'footprint.geojson',sha256:sha256(bytes),coverage:null,scenario:null,classMapping:[]}));
    const recordPaths=[];for(let i=0;i<records.length;i++){const file=path.join(f.root,`record-${i}.json`);await writeFile(file,JSON.stringify(records[i]));recordPaths.push(file);}
    const options={releaseId:'derived-synthetic',recordPaths,sourceRoot:f.root,outputRoot:path.join(f.root,'imports')};
    const imported=await importCandidate(options,{store});assert.equal(imported.status,'accepted',JSON.stringify(imported.blockers));
    const expected=JSON.parse((await readFile(path.join(f.root,records[0].sourceFile),'utf8')).split('\n')[0]);
    const {rows}=await pool.query("SELECT feature_id,attributes,ST_AsBinary(geom)=ST_AsBinary(ST_Multi(ST_GeomFromGeoJSON($1))) AS exact FROM hazard_features ORDER BY component_id,feature_id",[JSON.stringify(expected.geometry)]);
    assert.equal(rows.length,6);assert.ok(rows.every(r=>r.exact));assert.deepEqual(rows.map(r=>r.feature_id),['0','1','0','1','0','1']);assert.ok(rows.every(r=>r.attributes.class===Number(r.feature_id)+1));
    assert.equal((await store.getReleaseContext(options.releaseId,['accepted'])).synthetic,true);const pointer=await store.getCurrentRelease();
    for(const attack of ['document','index','earlier-source','earlier-stage']) {
      const files=['doc','evidence.json',records[0].sourceFile].map(p=>path.join(f.root,p)),backups=await Promise.all(files.map(file=>readFile(file))),suffix='-'+attack;
      const changed=records.map(r=>({...r,componentId:r.componentId+suffix,datasetId:r.datasetId+suffix})),paths=[];for(let i=0;i<changed.length;i++){const file=path.join(f.root,attack+'-'+i+'.json');await writeFile(file,JSON.stringify(changed[i]));paths.push(file);}
      const outputRoot=path.join(f.root,attack),lateStore={...store,pool:{query:(...args)=>pool.query(...args),connect:async()=>{const client=await pool.connect();return {release:()=>client.release(),query:async(sql,args)=>{const result=await client.query(sql,args);if(sql.startsWith('INSERT INTO pilot_boundaries')){let target=files[['document','index','earlier-source'].indexOf(attack)];if(attack==='earlier-stage'){const [run]=await readdir(outputRoot);for(const vector of await readdir(path.join(outputRoot,run,'0'))){const directory=path.join(outputRoot,run,'0',vector);if((await readdir(directory)).includes('source.geojsonl')){target=path.join(directory,'source.geojsonl');break;}}assert.ok(target,'Existing derived staged source required');}await writeFile(target,'late mutation after earlier vectors completed');}return result;}};}}};
      const failed=await importCandidate({...options,releaseId:'late-'+attack,recordPaths:paths,outputRoot},{store:lateStore});assert.equal(failed.status,'quarantined',attack);assert.match(failed.blockers.join(' '),/checksum/i);
      assert.equal((await pool.query('SELECT 1 FROM hazard_releases WHERE release_id=$1',['late-'+attack])).rowCount,0);assert.deepEqual(await store.getCurrentRelease(),pointer);
      for(let i=0;i<files.length;i++)await writeFile(files[i],backups[i]);
    }
    const faultRecords=records.map(r=>({...r,componentId:r.componentId+'-fault',datasetId:r.datasetId+'-fault'}));
    const faultPaths=[];for(let i=0;i<faultRecords.length;i++){const file=path.join(f.root,`fault-${i}.json`);await writeFile(file,JSON.stringify(faultRecords[i]));faultPaths.push(file);}
    const faultStore={...store,pool:{connect:async()=>{const client=await pool.connect();return {query:async(sql,args)=>{const result=await client.query(sql,args);if(sql.startsWith('INSERT INTO hazard_features'))await writeFile(path.join(f.root,records[0].geometryProcessing.lineage.file),'late evidence fault');return result;},release:()=>client.release()};},query:(...args)=>pool.query(...args)}};
    const failed=await importCandidate({...options,releaseId:'late-fault',recordPaths:faultPaths},{store:faultStore,runTool});assert.equal(failed.status,'quarantined');assert.match(failed.blockers.join(' '),/checksum/i);
    assert.equal((await pool.query("SELECT 1 FROM hazard_releases WHERE release_id='late-fault'")).rowCount,0);assert.equal((await pool.query("SELECT 1 FROM source_components WHERE component_id LIKE '%-fault'")).rowCount,0);assert.deepEqual(await store.getCurrentRelease(),pointer);
  } finally {await pool?.end();if(/^adya_test_[a-f0-9]{16}$/.test(schema))await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);await admin.end();}
});
