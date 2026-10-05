import { PbfWriter } from 'pbf';
function value(number, writer) { writer.writeVarintField(4, number); }
function feature(_input, writer) {
  writer.writeVarintField(1, 1);
  writer.writePackedVarint(2, [0, 0, 1, 1]);
  writer.writeVarintField(3, 3);
  writer.writePackedVarint(4, [9, 3600, 3600, 26, 992, 0, 0, 992, 991, 0, 15]);
}
function building(_input, writer) {
  writer.writeVarintField(15, 2); writer.writeStringField(1, 'building');
  writer.writeMessage(2, feature, null);
  writer.writeStringField(3, 'render_height'); writer.writeStringField(3, 'render_min_height');
  writer.writeMessage(4, value, 20); writer.writeMessage(4, value, 0);
  writer.writeVarintField(5, 4096);
}
const writer = new PbfWriter(); writer.writeMessage(3, building, null);
export const syntheticBuildingTile = Buffer.from(writer.finish());
export function syntheticArchive(sourceLayer, properties) {
  const tileWriter=new PbfWriter();
  tileWriter.writeMessage(3,(_input,layer)=>{
    layer.writeVarintField(15,2);layer.writeStringField(1,sourceLayer);
    layer.writeMessage(2,(_input,item)=>{
      item.writeVarintField(1,1);item.writePackedVarint(2,Object.keys(properties).flatMap((_key,index)=>[index,index]));
      item.writeVarintField(3,3);item.writePackedVarint(4,[9,3600,3600,26,992,0,0,992,991,0,15]);
    },null);
    for(const [key,property] of Object.entries(properties)) {
      layer.writeStringField(3,key);layer.writeMessage(4,(input,value)=>value.writeStringField(1,String(input)),property);
    }
    layer.writeVarintField(5,4096);
  },null);
  const tile=Buffer.from(tileWriter.finish()),directoryWriter=new PbfWriter();
  for(const number of [1,0,1,tile.length,1])directoryWriter.writeVarint(number);
  const directory=Buffer.from(directoryWriter.finish()),metadata=Buffer.from(JSON.stringify({name:'Synthetic software fixture',vector_layers:[{id:sourceLayer,fields:Object.fromEntries(Object.keys(properties).map(key=>[key,'String']))}]}));
  const header=Buffer.alloc(127);header.write('PMTiles');header[7]=3;
  for(const [offset,number] of [[8,127],[16,directory.length],[24,127+directory.length],[32,metadata.length],[40,127+directory.length+metadata.length],[48,0],[56,127+directory.length+metadata.length],[64,tile.length],[72,1],[80,1],[88,1]])header.writeBigUInt64LE(BigInt(number),offset);
  header[96]=1;header[97]=1;header[98]=1;header[99]=1;
  header.writeInt32LE(-1800000000,102);header.writeInt32LE(-850000000,106);header.writeInt32LE(1800000000,110);header.writeInt32LE(850000000,114);
  return Buffer.concat([header,directory,metadata,tile]);
}
export async function installArchiveFixture(page, manifest) {
  for(const product of [...manifest.hazards.flatMap(h=>h.products),manifest.pilotBoundary.product]) {
    product.minzoom=0;product.maxzoom=0;
    const bytes=syntheticArchive(product.sourceLayer,{displayClass:'Synthetic A',componentId:product.componentId,sourceFeatureId:'Synthetic feature',code:'A'});
    await page.route(`**${product.url}`,route=>{
      const range=route.request().headers().range;
      if(!range)return route.fulfill({body:bytes,contentType:'application/octet-stream',headers:{'Cache-Control':'public,max-age=31536000,immutable','Accept-Ranges':'bytes'}});
      const match=/^bytes=(\d+)-(\d*)$/.exec(range);if(!match)return route.fulfill({status:416});
      const start=Number(match[1]),end=Math.min(Number(match[2]||bytes.length-1),bytes.length-1);
      return route.fulfill({status:206,body:bytes.subarray(start,end+1),contentType:'application/octet-stream',headers:{'Content-Range':`bytes ${start}-${end}/${bytes.length}`,'Accept-Ranges':'bytes','Cache-Control':'public,max-age=31536000,immutable'}});
    });
  }
}
export async function installBasemapFixture(page) {
  await page.route('https://tiles.openfreemap.org/styles/liberty', route => route.fulfill({ json: {
    version: 8, sources: { synthetic: { type: 'vector', tiles: ['https://adya-tests.invalid/basemap/{z}/{x}/{y}.pbf'], maxzoom: 16, attribution: 'Synthetic interaction test only' } },
    layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#e4e9ec' } }, { id: 'building', type: 'fill', source: 'synthetic', 'source-layer': 'building', paint: { 'fill-color': '#d1d8dd' } }],
  } }));
  await page.route('https://adya-tests.invalid/basemap/**', route => route.fulfill({ body: syntheticBuildingTile, contentType: 'application/x-protobuf' }));
}
