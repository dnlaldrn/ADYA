import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile,stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { containedFile } from './files.mjs';
import { hashFile } from './geometry-research.mjs';
import { createApp } from '../../server/http/app.mjs';
import { createStore } from '../../server/hazards/store.mjs';
import { createDemoStore } from '../../server/hazards/demo-store.mjs';
import { loadEvidence } from './source-review.mjs';
import { reviewSource } from '../../server/hazards/registry.mjs';

export function demoFileHandler({appRoot,productsRoot,products,api}) {
  const archives=new Map(products.map(p=>[p.url,`${p.datasetId}/${p.componentId}.pmtiles`]));
  return async(request,response)=>{
    if(request.url?.startsWith('/api/') && api){api.emit('request',request,response);return;}
    try {
      if(!['GET','HEAD'].includes(request.method)){response.writeHead(405);response.end();return;}
      const pathname=new URL(request.url,'http://localhost').pathname,isArchive=pathname.startsWith('/hazard-products/'),relative=isArchive?archives.get(pathname):decodeURIComponent(pathname==='/'?'index.html':pathname.slice(1));
      if(!relative){response.writeHead(404);response.end();return;}
      const file=await containedFile(isArchive?productsRoot:appRoot,relative),size=(await stat(file)).size;
      const type=isArchive?'application/octet-stream':({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'}[path.extname(file)]??'application/octet-stream');
      let start=0,end=size-1,status=200;
      if(request.headers.range){const match=/^bytes=(\d+)-(\d*)$/.exec(request.headers.range);if(!match){response.writeHead(416,{'Content-Range':`bytes */${size}`});response.end();return;}start=Number(match[1]);end=match[2]?Math.min(Number(match[2]),size-1):size-1;if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end){response.writeHead(416,{'Content-Range':`bytes */${size}`});response.end();return;}status=206;}
      response.writeHead(status,{'Content-Type':type,'Content-Length':end-start+1,'Accept-Ranges':'bytes','Cache-Control':isArchive?'max-age=31536000,immutable':'no-cache','X-Content-Type-Options':'nosniff',...(status===206?{'Content-Range':`bytes ${start}-${end}/${size}`}:{})});
      if(request.method==='HEAD'){response.end();return;}const stream=createReadStream(file,{start,end});stream.on('error',()=>response.destroy());stream.pipe(response);
    } catch {if(!response.headersSent)response.writeHead(404);response.end();}
  };
}
export async function servePrivateDemo(runtimePath,port=4180) {
  const runtime=JSON.parse(await readFile(runtimePath,'utf8'));
  if(!/^adya_demo_[a-f0-9]{16}$/.test(runtime.schema))throw Error('Owned private demo schema required');
  const validation=JSON.parse(await readFile(runtime.validationReportPath,'utf8')),products=JSON.parse(await readFile(runtime.productReportPath,'utf8'));
  if(!validation.passed || validation.usage!=='demo' || validation.releaseId!==runtime.releaseId || validation.releaseEligible!==false || await hashFile(runtime.validationReportPath)!==runtime.validationReportSha256 || await hashFile(runtime.productReportPath)!==runtime.productReportSha256)throw Error('Matching automated demo validation/product identity required');
  for(const product of products.products)if(await hashFile(await containedFile(products.directory,`${product.datasetId}/${product.componentId}.pmtiles`))!==product.sha256)throw Error('Demo product artifact checksum mismatch');
  const c=JSON.parse(await readFile(runtime.connectionFile,'utf8')),pool=new pg.Pool({connectionString:`postgresql://${c.user}:${encodeURIComponent(c.password)}@${c.host}:${c.port}/${c.database}`,options:`-c search_path=${runtime.schema},public -c default_transaction_read_only=on`});
  try {
    const baseStore=createStore(pool),context=await baseStore.getReleaseContext(runtime.releaseId,['accepted']),evidence=await loadEvidence(runtime.sourceRoot);
    if(!context?.demo)throw Error('Matching accepted demo context required');
    for(const record of [...context.hazardPackages.flatMap(h=>h.sourceRecords),context.boundaryRecord])if(!reviewSource(record,evidence).approved || validation.inputHashes[record.componentId]!==record.sha256 || await hashFile(await containedFile(runtime.sourceRoot,record.sourceFile))!==record.sha256)throw Error('Demo source attribution, permitted use or byte verification failed');
    const store=await createDemoStore(baseStore,{releaseId:runtime.releaseId,manifest:validation.manifest}),api=createApp({store});
    const server=createServer(demoFileHandler({appRoot:path.resolve('dist'),productsRoot:products.directory,products:products.products,api}));
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
    server.on('close',()=>pool.end());return server;
  }catch(error){await pool.end();throw error;}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {const args=process.argv.slice(2);if(args[0]!=='--runtime'||!args[1]||args.length!==2&&!(args.length===4&&args[2]==='--port'))throw Error('Use --runtime private-runtime.json [--port 4180]');const port=args[3]===undefined?4180:Number(args[3]);if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid local port');const server=await servePrivateDemo(args[1],port);console.log(`Private Batangas demo: http://127.0.0.1:${port}`);for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>server.close());}
  catch{console.error('Private demo unavailable: check owned runtime, validation and product identities.');process.exitCode=1;}
}
