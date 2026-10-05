import { createHash } from 'node:crypto';

// ISO WKB in OGR's default little-endian order; preserves coordinate doubles.
export function polygonWkbSha256(geometry) {
  const hash=createHash('sha256'),header=Buffer.alloc(9),points=Buffer.alloc(65536);
  function start(type,count){header[0]=1;header.writeUInt32LE(type,1);header.writeUInt32LE(count,5);hash.update(header);}
  function polygon(rings){start(3,rings.length);for(const ring of rings){const size=Buffer.alloc(4);size.writeUInt32LE(ring.length);hash.update(size);let offset=0;for(const coordinate of ring){if(coordinate.length!==2||coordinate.some(v=>!Number.isFinite(v)||Object.is(v,-0)))throw Error('Require finite 2D binary coordinates');points.writeDoubleLE(coordinate[0],offset);points.writeDoubleLE(coordinate[1],offset+8);offset+=16;if(offset===points.length){hash.update(points);offset=0;}}if(offset)hash.update(points.subarray(0,offset));}}
  if(geometry.type==='Polygon')polygon(geometry.coordinates);
  else if(geometry.type==='MultiPolygon'){start(6,geometry.coordinates.length);for(const rings of geometry.coordinates)polygon(rings);}
  else throw Error('Require polygonal ISO WKB geometry');
  return hash.digest('hex');
}
