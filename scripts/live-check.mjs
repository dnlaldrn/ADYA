// Manual probe of the real live providers (not part of npm test).
import { createLive } from '../server/live/index.mjs';
import { eoxTiles } from '../src/resident/mapBasemap.js';

let failed = false;
const satellite = await createLive({ logger: { event: (name, fields) => console.error(name, fields) } }).satellite();
const lagMinutes = satellite.issuedAt ? Math.round((Date.now() - Date.parse(satellite.issuedAt)) / 60e3) : null;
console.log(`GIBS Himawari: ${satellite.status}, ${satellite.data?.times.length ?? 0} frames, newest ${satellite.issuedAt} (${lagMinutes} min behind)`);
failed ||= satellite.status !== 'ok';
if (satellite.data) {
  const tile = satellite.data.tiles.replace('{time}', satellite.issuedAt).replace('{z}/{y}/{x}', '4/7/13');
  const response = await fetch(tile);
  console.log(`GIBS tile: ${response.status} ${response.headers.get('content-type')} CORS=${response.headers.get('access-control-allow-origin')}`);
  failed ||= !response.ok;
}
const rainfall = await createLive().rainfall({ lat2: 13.94, lon2: 121.16 });
const rainLag = rainfall.issuedAt ? Math.round((Date.now() - Date.parse(rainfall.issuedAt)) / 3600e3 * 10) / 10 : null;
console.log(`GIBS IMERG rainfall: ${rainfall.status}, newest ${rainfall.issuedAt} (${rainLag} h behind), Lipa reading ${JSON.stringify(rainfall.data?.point)}`);
failed ||= rainfall.status !== 'ok' || !rainfall.data?.point;
const warnings = await createLive().warnings();
console.log(`PAGASA CAP warnings: ${warnings.status}, ${warnings.data?.alerts.length ?? 0} active, ${warnings.data?.incomplete ?? '?'} unreadable`);
failed ||= warnings.status !== 'ok' || warnings.data.incomplete > 0;
const eox = await fetch(eoxTiles.replace('{z}/{y}/{x}', '10/486/861'));
console.log(`EOX Sentinel-2 Cloudless: ${eox.status} ${eox.headers.get('content-type')} CORS=${eox.headers.get('access-control-allow-origin')}`);
failed ||= !eox.ok;
process.exitCode = failed ? 1 : 0;
