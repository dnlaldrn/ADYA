import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { inspectMapPolicy,displayFeatures } from '../../tools/hazards/map-policy.mjs';
import { syntheticSource } from '../helpers/hazard-fixtures.mjs';
if(!process.env.TEST_DATABASE_URL)throw Error('Isolated TEST_DATABASE_URL required for actual map policy checks');

test('actual PostGIS demo ambiguity and documented priority affect display only',async()=>{
  const schema='adya_test_'+randomBytes(8).toString('hex'),admin=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});let pool;
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);pool=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL,options:`-c search_path=${schema},public`});await pool.query(await readFile(new URL('../../server/db/migrations/001-hazard-releases.sql',import.meta.url),'utf8'));
    const record=syntheticSource({componentId:'component',coverage:null,usage:'demo',approval:{status:'demo-verified',reviewer:'Automated synthetic checks',reviewedAt:'2026-10-05T00:00:00Z'}}),context={demo:true,releaseId:'test',boundaryId:'boundary',hazardPackages:[{hazardId:'flood',sourceRecords:[record]}]},store={pool};
    await pool.query("INSERT INTO hazard_releases(release_id,status,context) VALUES('test','candidate',$1)",[context]);await pool.query("INSERT INTO source_components(component_id,record) VALUES('component',$1)",[record]);await pool.query("INSERT INTO release_components VALUES('test','component')");await pool.query("INSERT INTO pilot_boundaries VALUES('boundary',$1,ST_Multi(ST_GeomFromText('POLYGON ((0 0,4 0,4 4,0 4,0 0))',4326)))",[record]);
    for(const [fid,code,wkt]of [['0','A','POLYGON ((0 0,3 0,3 3,0 3,0 0))'],['1','B','POLYGON ((1 1,2 1,2 2,1 2,1 1))']])await pool.query('INSERT INTO hazard_features VALUES($1,$2,$3,ST_Multi(ST_GeomFromText($4,4326)))',['component',fid,{code},wkt]);
    const before=(await pool.query('SELECT ST_AsBinary(geom) AS binary FROM hazard_features ORDER BY feature_id')).rows;
    const policy=await inspectMapPolicy({store,context,displayConfig:{}});assert.equal(policy.inventory[0].resolution,'ambiguous');
    const features=await displayFeatures({store,context,record,kind:'hazard',policy});assert.equal(features.length,2);assert.equal(features.find(f=>f.properties.displayAmbiguity).properties.sourceFeatureId,'0,1');assert.equal(features.filter(f=>!f.properties.displayAmbiguity).length,1,'Fully masked lower feature is omitted from classified display');
    const area=await pool.query('SELECT ST_Area(ST_GeomFromGeoJSON($1)) AS area',[JSON.stringify(features.find(f=>f.properties.displayAmbiguity).geometry)]);assert.equal(area.rows[0].area,1);
    record.rules.overlapResolution={priority:['Synthetic B','Synthetic A'],evidenceRefs:['synthetic-document']};const priority=await inspectMapPolicy({store,context,displayConfig:{}}),masked=await displayFeatures({store,context,record,kind:'hazard',policy:priority});assert.equal(masked.length,2);assert.ok(masked.every(f=>!f.properties.displayAmbiguity));
    assert.deepEqual((await pool.query('SELECT ST_AsBinary(geom) AS binary FROM hazard_features ORDER BY feature_id')).rows,before);
    const peer={...record,componentId:'peer',rules:{...record.rules,overlapResolution:null}};record.rules.overlapResolution=null;context.hazardPackages[0].sourceRecords.push(peer);
    await pool.query('INSERT INTO source_components VALUES($1,$2)',['peer',peer]);await pool.query("INSERT INTO release_components VALUES('test','peer')");
    await pool.query("INSERT INTO hazard_features SELECT 'peer','0',jsonb_build_object('code','B'),geom FROM hazard_features WHERE component_id='component' AND feature_id='0'");
    const coincident=await inspectMapPolicy({store,context,displayConfig:{}});
    for(const source of [record,peer]){const display=await displayFeatures({store,context,record:source,kind:'hazard',policy:coincident});if(source===peer)assert.equal(display.length,1);const ambiguous=display.find(f=>f.properties.displayAmbiguity && JSON.parse(f.properties.contributingComponentIds).includes('peer'));assert.ok(ambiguous);assert.deepEqual(JSON.parse(ambiguous.properties.contributingComponentIds),['component','peer']);const area=await pool.query('SELECT ST_Area(ST_GeomFromGeoJSON($1)) AS area',[JSON.stringify(ambiguous.geometry)]);assert.equal(area.rows[0].area,9);}
    record.coverage={file:'verified.geojson',sha256:'a'.repeat(64),crs:'EPSG:4326',evidenceRefs:['synthetic-document']};await pool.query("INSERT INTO coverage_areas VALUES('component','coverage',ST_Multi(ST_GeomFromText('POLYGON ((0 0,1 0,1 1,0 1,0 0))',4326)))");
    const covered=await inspectMapPolicy({store,context,displayConfig:{}});assert.equal(covered.inventory.find(p=>p.componentB==='peer'&&p.featureA==='0').area,1,'Known component coverage must bound demo conflict inventory');
  } finally {await pool?.end();if(/^adya_test_[a-f0-9]{16}$/.test(schema))await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);await admin.end();}
});

test('map policy pair inventory keeps edge contacts, area overlaps and skips separated features',async()=>{
  const schema='adya_test_'+randomBytes(8).toString('hex'),admin=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});let pool;
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);pool=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL,options:`-c search_path=${schema},public`});await pool.query(await readFile(new URL('../../server/db/migrations/001-hazard-releases.sql',import.meta.url),'utf8'));
    const record=syntheticSource({componentId:'component',coverage:null,usage:'demo',approval:{status:'demo-verified',reviewer:'Automated synthetic checks',reviewedAt:'2026-10-05T00:00:00Z'}}),context={demo:true,releaseId:'test',boundaryId:'boundary',hazardPackages:[{hazardId:'flood',sourceRecords:[record]}]},store={pool};
    await pool.query("INSERT INTO hazard_releases(release_id,status,context) VALUES('test','candidate',$1)",[context]);await pool.query("INSERT INTO source_components(component_id,record) VALUES('component',$1)",[record]);await pool.query("INSERT INTO release_components VALUES('test','component')");await pool.query("INSERT INTO pilot_boundaries VALUES('boundary',$1,ST_Multi(ST_GeomFromText('POLYGON ((0 0,6 0,6 6,0 6,0 0))',4326)))",[record]);
    for(const [fid,code,wkt]of [['0','A','POLYGON ((0 0,1 0,1 1,0 1,0 0))'],['1','B','POLYGON ((1 0,2 0,2 1,1 1,1 0))'],['2','A','POLYGON ((1.5 0.5,2.5 0.5,2.5 1.5,1.5 1.5,1.5 0.5))'],['3','B','POLYGON ((4 4,5 4,5 5,4 5,4 4))'],['4','A','POLYGON ((4.9 5.5,5.5 4.9,5.5 5.5,4.9 5.5))'],['5','A','POLYGON ((5.5 0,8 0,8 0.4,5.5 0.4,5.5 0))'],['6','B','POLYGON ((5.5 0.5,7 0.5,7 0,8 0,8 0.6,5.5 0.6,5.5 0.5))'],['7','A','POLYGON ((7 2,8 2,8 3,7 3,7 2))'],['8','B','POLYGON ((8 2,9 2,9 3,8 3,8 2))']])await pool.query('INSERT INTO hazard_features VALUES($1,$2,$3,ST_Multi(ST_GeomFromText($4,4326)))',['component',fid,{code},wkt]);
    const policy=await inspectMapPolicy({store,context,displayConfig:{}});
    // Contacts are recorded unclipped (an outside-boundary contact 7-8 is listed); only area overlaps are clipped and masked.
    assert.deepEqual(policy.inventory.map(p=>[p.featureA,p.featureB,p.dimensions,p.resolution]),[['0','1',[1],'preserve-contact'],['1','2',[2],'ambiguous'],['7','8',[1],'preserve-contact']]);
    const display=await displayFeatures({store,context,record,kind:'hazard',policy});
    assert.equal(display.filter(f=>f.properties.displayAmbiguity).length,1,'Only the 1-2 area overlap is masked');
    assert.ok(!display.some(f=>['7','8'].includes(f.properties.sourceFeatureId)),'Features outside the boundary stay out of the map');
    assert.equal(policy.inventory[1].area,0.25);
  } finally {await pool?.end();if(/^adya_test_[a-f0-9]{16}$/.test(schema))await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);await admin.end();}
});

test('hazard display is clipped to the overlap of boundary and coverage in one step',async()=>{
  const schema='adya_test_'+randomBytes(8).toString('hex'),admin=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});let pool;
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);pool=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL,options:`-c search_path=${schema},public`});await pool.query(await readFile(new URL('../../server/db/migrations/001-hazard-releases.sql',import.meta.url),'utf8'));
    const record=syntheticSource({componentId:'component',usage:'demo',approval:{status:'demo-verified',reviewer:'Automated synthetic checks',reviewedAt:'2026-10-05T00:00:00Z'}}),context={demo:true,releaseId:'test',boundaryId:'boundary',hazardPackages:[{hazardId:'flood',sourceRecords:[record]}]},store={pool};
    await pool.query("INSERT INTO hazard_releases(release_id,status,context) VALUES('test','candidate',$1)",[context]);await pool.query("INSERT INTO source_components(component_id,record) VALUES('component',$1)",[record]);await pool.query("INSERT INTO release_components VALUES('test','component')");
    await pool.query("INSERT INTO pilot_boundaries VALUES('boundary',$1,ST_Multi(ST_GeomFromText('POLYGON ((0 0,4 0,4 4,0 4,0 0))',4326)))",[record]);
    await pool.query("INSERT INTO coverage_areas VALUES('component','coverage',ST_Multi(ST_GeomFromText('POLYGON ((2 2,6 2,6 6,2 6,2 2))',4326)))");
    await pool.query("INSERT INTO hazard_features VALUES('component','0',$1,ST_Multi(ST_GeomFromText('POLYGON ((1 1,5 1,5 5,1 5,1 1))',4326)))",[{code:'A'}]);
    const policy=await inspectMapPolicy({store,context,displayConfig:{}});
    const [feature]=await displayFeatures({store,context,record,kind:'hazard',policy});
    const area=await pool.query('SELECT ST_Area(ST_GeomFromGeoJSON($1)) AS area, ST_Equals(ST_GeomFromGeoJSON($1),ST_GeomFromText($2,4326)) AS exact',[JSON.stringify(feature.geometry),'POLYGON ((2 2,4 2,4 4,2 4,2 2))']);
    assert.equal(area.rows[0].area,4,'feature ∩ boundary ∩ coverage');
    assert.equal(area.rows[0].exact,true);
  } finally {await pool?.end();if(/^adya_test_[a-f0-9]{16}$/.test(schema))await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);await admin.end();}
});
