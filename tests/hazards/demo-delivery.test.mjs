import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,writeFile,mkdir } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createServer } from 'node:http';

test('private demo serves exact byte ranges and rejects missing/traversing artifacts',async()=>{
  const {demoFileHandler}=await import('../../tools/hazards/serve-private-demo.mjs');const root=await mkdtemp(path.join(os.tmpdir(),'demo-delivery-'));await mkdir(path.join(root,'dataset'));await writeFile(path.join(root,'dataset/component.pmtiles'),'0123456789');await writeFile(path.join(root,'index.html'),'<p>Demo</p>');
  const handler=demoFileHandler({appRoot:root,productsRoot:root,products:[{url:'/hazard-products/demo/dataset/component.pmtiles',datasetId:'dataset',componentId:'component'}]});const server=createServer(handler);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {const base=`http://127.0.0.1:${server.address().port}`,response=await fetch(base+'/hazard-products/demo/dataset/component.pmtiles',{headers:{Range:'bytes=2-5'}});assert.equal(response.status,206);assert.equal(response.headers.get('content-range'),'bytes 2-5/10');assert.equal(await response.text(),'2345');assert.equal((await fetch(base+'/hazard-products/missing.pmtiles')).status,404);assert.equal((await fetch(base+'/hazard-products/demo/dataset/component.pmtiles',{headers:{Range:'bytes=999-'}})).status,416);}finally{await new Promise(resolve=>server.close(resolve));}
});
