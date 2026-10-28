import { sha256 } from './files.mjs';
import { matchClass } from '../../server/hazards/assess.mjs';

function footprint(context,record,alias) {
  if(context.demo && !record.coverage)return `ST_Intersection(${alias}.geom,b.geom)`;
  // Clip once against boundary ∩ coverage: re-clipping an already clipped million-vertex polygon is orders of magnitude slower on GEOS 3.9.
  return `ST_Intersection(${alias}.geom,ST_Intersection(b.geom,(SELECT ST_UnaryUnion(ST_Collect(c.geom)) FROM coverage_areas c WHERE c.component_id=${alias}.component_id)))`;
}
export function mapPolicyIdentity(context,displayConfig) {
  return sha256(JSON.stringify({demo:Boolean(context.demo),rules:context.hazardPackages.flatMap(h=>h.sourceRecords.map(r=>({componentId:r.componentId,rules:r.rules,coverage:r.coverage,sha256:r.sha256,geometryProcessing:r.geometryProcessing??null}))),displayConfig}));
}
export async function inspectMapPolicy({store,context,displayConfig}) {
  const inventory=[],blockers=[],evidenceHashes={};
  for(const pkg of context.hazardPackages) {
    // Intersect raw source polygons (bbox prefilter, no ST_Intersects), then clip only the area overlap to boundary/coverage:
    // same area set as intersecting clipped features, ~50x faster and free of clip-rounding slivers. Line/point contacts are
    // kept unclipped: they never mask display, and clipping 100k-part contact collections takes hours on GEOS 3.9.
    const records=pkg.sourceRecords,ids=records.map(r=>r.componentId);
    const {rows}=await store.pool.query(`WITH features AS (SELECT g.* FROM hazard_features g JOIN release_components rc USING(component_id) WHERE rc.release_id=$1 AND g.component_id=ANY($3::text[])), raw AS MATERIALIZED (SELECT a.component_id AS "componentA",z.component_id AS "componentB",a.feature_id AS "featureA",z.feature_id AS "featureB",a.attributes AS "attributesA",z.attributes AS "attributesB",ST_Intersection(a.geom,z.geom) AS geom FROM features a JOIN features z ON (a.component_id,a.feature_id)<(z.component_id,z.feature_id) AND a.geom && z.geom), pairs AS MATERIALIZED (SELECT r."componentA",r."componentB",r."featureA",r."featureB",r."attributesA",r."attributesB",ST_Collect(ARRAY[CASE WHEN r."componentB"=ANY($4::text[]) THEN ST_Intersection(CASE WHEN r."componentA"=ANY($4::text[]) THEN ST_Intersection(ST_CollectionExtract(r.geom,3),b.geom) ELSE ST_Intersection(ST_CollectionExtract(r.geom,3),ST_Intersection(b.geom,(SELECT ST_UnaryUnion(ST_Collect(c.geom)) FROM coverage_areas c WHERE c.component_id=r."componentA"))) END,b.geom) ELSE ST_Intersection(CASE WHEN r."componentA"=ANY($4::text[]) THEN ST_Intersection(ST_CollectionExtract(r.geom,3),b.geom) ELSE ST_Intersection(ST_CollectionExtract(r.geom,3),ST_Intersection(b.geom,(SELECT ST_UnaryUnion(ST_Collect(c.geom)) FROM coverage_areas c WHERE c.component_id=r."componentA"))) END,ST_Intersection(b.geom,(SELECT ST_UnaryUnion(ST_Collect(c.geom)) FROM coverage_areas c WHERE c.component_id=r."componentB"))) END,ST_CollectionExtract(r.geom,1),ST_CollectionExtract(r.geom,2)]) AS geom FROM raw r JOIN pilot_boundaries b ON b.boundary_id=$2 WHERE NOT ST_IsEmpty(r.geom)) SELECT "componentA","componentB","featureA","featureB","attributesA","attributesB",ARRAY(SELECT DISTINCT ST_Dimension(d.geom) FROM ST_Dump(geom) d WHERE NOT ST_IsEmpty(d.geom) ORDER BY 1) AS dimensions,ST_Area(ST_CollectionExtract(geom,3)) AS area,ST_AsGeoJSON(ST_CollectionExtract(geom,3),17)::jsonb AS "overlapGeometry",ST_AsBinary(ST_CollectionExtract(geom,3))=ST_AsBinary(ST_GeomFromGeoJSON(ST_AsGeoJSON(ST_CollectionExtract(geom,3),17))) AS "overlapExact" FROM pairs WHERE NOT ST_IsEmpty(geom) ORDER BY "componentA","featureA","componentB","featureB"`,[context.releaseId,context.boundaryId,ids,records.filter(r=>context.demo&&!r.coverage).map(r=>r.componentId)]);
    for(const row of rows) {
      if(!Array.isArray(row.dimensions) || row.dimensions.some(d=>![0,1,2].includes(d)) || !Number.isFinite(row.area) || row.area<0)throw Error('Map intersection inventory failed');
      if(row.overlapGeometry && row.overlapExact!==true)throw Error('Map pair polygon serialization changed native binary geometry');
      const a=records.find(r=>r.componentId===row.componentA),b=records.find(r=>r.componentId===row.componentB),classA=matchClass(row.attributesA,a.classMapping)?.displayClass,classB=matchClass(row.attributesB,b.classMapping)?.displayClass;
      if(!classA||!classB)throw Error('Unsupported mapped class in policy inventory');
      let resolution='same-class',priority=null;
      if(classA!==classB) {
        if(!row.dimensions.includes(2))resolution='preserve-contact';
        else {
          const rule=a.componentId===b.componentId?a.rules.overlapResolution:null;
          if(rule && [classA,classB].every(label=>rule.priority.includes(label))){resolution='documented-rule';priority=rule.priority;for(const ref of rule.evidenceRefs)evidenceHashes[ref]=ref;}
          else if(context.demo)resolution='ambiguous';
          else {resolution='blocked';blockers.push(`${pkg.hazardId}: ${row.componentA}/${row.featureA} versus ${row.componentB}/${row.featureB}: documented complete priority required`);}
        }
      }
      inventory.push({...row,hazardId:pkg.hazardId,classA,classB,resolution,priority});
    }
  }
  return {inventory,inventorySha256:sha256(JSON.stringify(inventory)),policySha256:mapPolicyIdentity(context,displayConfig),evidenceHashes,blockers};
}
export async function displayFeatures({store,context,record,kind,policy}) {
  const table={hazard:'hazard_features',coverage:'coverage_areas',nodata:'nodata_areas'}[kind];if(!table)throw Error('Unsupported display source kind');
  const masks=[];
  if(kind==='hazard')for(const pair of policy.inventory) {
    for(const [component,feature,peerComponent,peerFeature,label,peerLabel]of [[pair.componentA,pair.featureA,pair.componentB,pair.featureB,pair.classA,pair.classB],[pair.componentB,pair.featureB,pair.componentA,pair.featureA,pair.classB,pair.classA]]) {
      if(component!==record.componentId)continue;
      if(pair.resolution==='ambiguous'||pair.resolution==='documented-rule'&&pair.priority.indexOf(peerLabel)<pair.priority.indexOf(label))masks.push({feature,peerComponent,peerFeature,overlapGeometry:pair.overlapGeometry??null});
    }
  }
  const clip=kind==='hazard'?footprint(context,record,'g'):'ST_Intersection(g.geom,b.geom)',geometry=`ST_CollectionExtract(${masks.length?`ST_Difference(${clip},COALESCE(mask.geom,ST_GeomFromText('MULTIPOLYGON EMPTY',4326)))`:clip},3)`;
  const lateral=masks.length?`LEFT JOIN LATERAL (SELECT ST_UnaryUnion(ST_Collect(CASE WHEN m."overlapGeometry" IS NULL THEN peer.geom ELSE ST_GeomFromGeoJSON(m."overlapGeometry") END)) AS geom FROM jsonb_to_recordset($4::jsonb) AS m(feature text,"peerComponent" text,"peerFeature" text,"overlapGeometry" jsonb) JOIN hazard_features peer ON peer.component_id=m."peerComponent" AND peer.feature_id=m."peerFeature" WHERE m.feature=g.feature_id) mask ON true`:'';
  const params=[context.releaseId,record.componentId,context.boundaryId];if(masks.length)params.push(JSON.stringify(masks));
  const {rows}=await store.pool.query(`WITH display AS MATERIALIZED (SELECT g.feature_id,${kind==='hazard'?'g.attributes,':''}${geometry} AS geom FROM ${table} g JOIN release_components rc USING(component_id) JOIN pilot_boundaries b ON b.boundary_id=$3 ${lateral} WHERE rc.release_id=$1 AND g.component_id=$2) SELECT feature_id,${kind==='hazard'?'attributes,':''}ST_AsGeoJSON(geom)::jsonb AS geometry FROM display WHERE NOT ST_IsEmpty(geom) ORDER BY feature_id`,params);
  const features=rows.map(row=>({type:'Feature',id:String(row.feature_id),geometry:row.geometry,properties:{...(row.attributes??{}),sourceFeatureId:String(row.feature_id),componentId:record.componentId,...(kind==='hazard'?{displayClass:matchClass(row.attributes,record.classMapping)?.displayClass,subtype:record.subtype}:{})}}));
  if(kind==='hazard' && context.demo)for(const pair of policy.inventory.filter(p=>p.resolution==='ambiguous' && [p.componentA,p.componentB].includes(record.componentId))) {
    const result=pair.overlapGeometry?{rows:[{geometry:pair.overlapGeometry}]}:await store.pool.query(`SELECT ST_AsGeoJSON(ST_CollectionExtract(ST_Intersection(ST_Intersection(a.geom,z.geom),b.geom),3))::jsonb AS geometry FROM hazard_features a JOIN hazard_features z ON z.component_id=$3 AND z.feature_id=$4 JOIN pilot_boundaries b ON b.boundary_id=$5 WHERE a.component_id=$1 AND a.feature_id=$2`,[pair.componentA,pair.featureA,pair.componentB,pair.featureB,context.boundaryId]);
    for(const row of result.rows)if(row.geometry?.coordinates?.length)features.push({type:'Feature',id:`ambiguous:${pair.componentA}:${pair.featureA}:${pair.componentB}:${pair.featureB}`,geometry:row.geometry,properties:{componentId:record.componentId,displayAmbiguity:true,displayClass:'Ambiguous source classifications',sourceFeatureId:`${pair.featureA},${pair.featureB}`,contributingComponentIds:JSON.stringify([pair.componentA,pair.componentB]),contributingFeatureIds:JSON.stringify([pair.featureA,pair.featureB]),contributingAttributes:JSON.stringify([pair.attributesA,pair.attributesB])}});
  }
  if(kind!=='nodata' && !features.length)throw Error('Required map product contains no verified clipped geometry');return features;
}
