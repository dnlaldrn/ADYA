import test from 'node:test';
import assert from 'node:assert/strict';
import { polygonWkbSha256 } from '../../tools/hazards/geometry-wkb.mjs';

test('streamed polygon binary hashes match independent native OGR ISO WKB',()=>{
  const rings=[[[121,13.614619600000095],[122,13.614619600000095],[122,14],[121,13.614619600000095]]];
  assert.equal(polygonWkbSha256({type:'Polygon',coordinates:rings}),'e2e860aa6c6ba47977ad999d95ff18e301ee7f8ee4f42c4cbe5b27f886d932cf');
  assert.equal(polygonWkbSha256({type:'MultiPolygon',coordinates:[rings,rings]}),'02ec823c1aa85e01c5b46893520cac8001fe42a8eac44ce3cc63a48e6b20e20b');
  assert.throws(()=>polygonWkbSha256({type:'Polygon',coordinates:[[[121,13,7]]]}),/2D/);
});
