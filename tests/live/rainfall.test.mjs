import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { decodePalettedPng } from '../../server/live/png.mjs';
import { parseColormap, pixelOf, readPoint, tileUrlFor } from '../../server/live/rainfall.mjs';
import { createLive } from '../../server/live/index.mjs';
import { createApp } from '../../server/http/app.mjs';
import { validateLiveEnvelope } from '../../shared/live-contract.mjs';

async function withServer(deps, run) {
  const server = createApp(deps); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { return await run(`http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

// Encodes an 8-bit paletted PNG, cycling through every row filter type.
function palettedPng(width, height, index, colorType = 3) {
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0); out.write(type, 4, 'latin1'); data.copy(out, 8);
    return out; // CRC is not checked by the decoder
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = colorType;
  const rows = [], px = (x, y) => index(x, y);
  for (let y = 0; y < height; y++) {
    const filter = y % 5, row = Buffer.alloc(width + 1);
    row[0] = filter;
    for (let x = 0; x < width; x++) {
      const v = px(x, y), a = x ? px(x - 1, y) : 0, b = y ? px(x, y - 1) : 0, c = x && y ? px(x - 1, y - 1) : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      row[x + 1] = (v - pred) & 255;
    }
    rows.push(row);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('PLTE', Buffer.alloc(768)), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}

const entries = [
  '<ColorMapEntry rgb="128,128,128" transparent="true" nodata="true" ref="0"/>',
  '<ColorMapEntry rgb="191,191,191" transparent="true" sourceValue="[-INF,0.1)" value="[-INF,0.1)" ref="1"/>',
  ...Array.from({ length: 60 }, (_, i) => `<ColorMapEntry rgb="0,1,2" transparent="false" value="[${(0.1 + i * 0.5).toFixed(4)},${(0.6 + i * 0.5).toFixed(4)})" ref="${i + 2}"/>`),
  '<ColorMapEntry rgb="119,0,0" transparent="false" value="[53.0884,+INF)" ref="62"/>',
];
const colormapXml = `<ColorMaps><ColorMap><Entries>${entries.join('\n')}</Entries></ColorMap></ColorMaps>`;
const domains = '<Domains><Domain>2026-10-27T04:30:00Z/2026-10-27T10:30:00Z/PT30M</Domain></Domains>';
const lipa = { lat2: 13.94, lon2: 121.16 };
const now = Date.parse('2026-10-27T16:00:00Z');

test('paletted PNG decoder reverses every filter type and rejects other formats', () => {
  const index = (x, y) => (x * 7 + y * 13 + ((x * y) % 11)) & 255;
  const image = decodePalettedPng(palettedPng(37, 23, index));
  for (let y = 0; y < 23; y++) for (let x = 0; x < 37; x++) assert.equal(image.at(x, y), index(x, y));
  assert.throws(() => decodePalettedPng(palettedPng(2, 2, () => 0, 6)), /paletted/);
  assert.throws(() => decodePalettedPng(Buffer.from('not a png')));
});

test('IMERG colormap separates no data, below 0.1 mm/h and rain ranges', () => {
  const classes = parseColormap(colormapXml);
  assert.deepEqual(classes.get(0), { state: 'nodata' });
  assert.deepEqual(classes.get(1), { state: 'below', max: 0.1 });
  assert.deepEqual(classes.get(2), { state: 'rain', min: 0.1, max: 0.6 });
  assert.deepEqual(classes.get(62), { state: 'rain', min: 53.0884, max: null });
  assert.throws(() => parseColormap('<ColorMaps/>'));
});

test('point pixel maths and tile URL use GIBS row/column order', () => {
  assert.deepEqual(pixelOf(0, 0, 6), { col: 32, row: 32, x: 0, y: 0 });
  const { col, row } = pixelOf(13.94, 121.16, 6);
  assert.deepEqual([col, row], [53, 29]);
  assert.match(tileUrlFor('2026-10-27T10:30:00Z', lipa), /IMERG_Precipitation_Rate_30min\/default\/2026-10-27T10:30:00Z\/GoogleMapsCompatible_Level6\/6\/29\/53\.png$/);
  const classes = parseColormap(colormapXml);
  for (const [value, expected] of [[0, 'nodata'], [1, 'below'], [5, 'rain']]) assert.equal(readPoint(palettedPng(256, 256, () => value), classes, lipa).state, expected);
  assert.throws(() => readPoint(palettedPng(256, 256, () => 200), classes, lipa), /Unknown IMERG class/);
});

function rainfallLive({ tile = () => palettedPng(256, 256, () => 5), failTile = false } = {}) {
  const requested = [];
  const fetchImpl = async url => {
    requested.push(url);
    if (url.endsWith('.xml') && url.includes('/all/')) return new Response(domains);
    if (url.includes('colormaps')) return new Response(colormapXml);
    if (failTile) throw new TypeError('offline');
    return new Response(tile());
  };
  return { live: createLive({ now: () => now, fetchImpl }), requested };
}

test('rainfall envelope carries the newest frame, and the point reading only when asked', async () => {
  const { live, requested } = rainfallLive();
  const overlay = validateLiveEnvelope(await live.rainfall(null));
  assert.equal(overlay.kind, 'observed'); assert.equal(overlay.status, 'ok');
  assert.deepEqual(overlay.data.times, ['2026-10-27T10:30:00Z']); assert.equal(overlay.data.point, null);
  const withPoint = validateLiveEnvelope(await live.rainfall(lipa));
  assert.deepEqual(withPoint.data.point, { area: lipa, state: 'rain', min: 1.6, max: 2.1, time: '2026-10-27T10:30:00Z' });
  await live.rainfall({ lat2: 14.6, lon2: 120.98 });
  assert.equal(requested.filter(u => u.endsWith('/6/29/53.png')).length, 1, 'nearby areas share one decoded tile');
  assert.equal(requested.filter(u => u.includes('colormaps')).length, 1);
});

test('a failed or unreadable point is null (never "no rain") while the overlay stays available', async () => {
  for (const options of [{ failTile: true }, { tile: () => Buffer.from('garbage') }]) {
    const body = validateLiveEnvelope(await rainfallLive(options).live.rainfall(lipa));
    assert.equal(body.status, 'ok'); assert.equal(body.data.point, null);
  }
});

test('GET /api/live/rainfall serves overlay and point, rejects bad coordinates', async () => {
  await withServer({ store: {}, live: rainfallLive().live }, async base => {
    assert.equal((await (await fetch(`${base}/api/live/rainfall`)).json()).data.point, null);
    const body = await (await fetch(`${base}/api/live/rainfall?lat=13.94187&lon=121.16349`)).json();
    assert.deepEqual(body.data.point.area, lipa);
    assert.equal((await fetch(`${base}/api/live/rainfall?lat=abc&lon=1`)).status, 400);
  });
});
