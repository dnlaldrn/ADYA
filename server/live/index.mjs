import { liveEnvelope } from '../../shared/live-contract.mjs';
import { createLiveCache, fetchText } from './cache.mjs';
import { satelliteFeed, satelliteFreshness, loadSatellite } from './satellite.mjs';
import { forecastFeed, forecastFreshness, loadForecast } from './forecast.mjs';
import { warningsFeed, warningsFreshness, createWarningsLoader } from './warnings.mjs';
import { rainfallFeed, rainfallFreshness, loadRainfallFrames, parseColormap, readPoint, tileUrlFor, colormapUrl } from './rainfall.mjs';

export function createLive({ fetchImpl = fetch, now = () => Date.now(), logger } = {}) {
  const get = createLiveCache({ now, onError: key => logger?.event('live_feed_unavailable', { feed: key.split(':')[0] }) });
  const text = url => fetchText(url, { fetchImpl });
  const loadWarnings = createWarningsLoader();
  const bytes = url => fetchText(url, { fetchImpl, read: response => response.arrayBuffer() });
  return {
    async satellite() {
      const entry = await get('satellite', satelliteFreshness.cadenceMs, () => loadSatellite(text, now()));
      return liveEnvelope(satelliteFeed, entry, satelliteFreshness, now());
    },
    // Nationwide list; matching to the resident happens in the browser (Batangas pilot rule).
    async warnings() {
      const entry = await get('warnings', warningsFreshness.cadenceMs, () => loadWarnings(text, now()));
      return liveEnvelope(warningsFeed, entry, warningsFreshness, now());
    },
    // `area` must already be rounded (roundPoint).
    async forecast(area) {
      const entry = await get(`forecast:${area.lat2},${area.lon2}`, forecastFreshness.cadenceMs, () => loadForecast(text, area, now()));
      return liveEnvelope(forecastFeed, entry, forecastFreshness, now());
    },
    // Overlay frame, plus the reading at a rounded area when given. A failed reading is null, never "no rain".
    async rainfall(area) {
      const frames = await get('rainfall', rainfallFreshness.cadenceMs, () => loadRainfallFrames(text, now()));
      let point = null;
      if (area && frames) {
        const time = frames.data.times[0];
        const classes = await get('rainfall:colormap', 24 * 3600e3, async () => ({ data: parseColormap(await text(colormapUrl)) }));
        // One z6 tile covers most of Luzon, so nearby residents share it.
        const tile = classes && (await get(`rainfall:tile:${tileUrlFor(time, area)}`, rainfallFreshness.cadenceMs, async () => ({ data: await bytes(tileUrlFor(time, area)) })));
        if (tile) {
          try {
            point = { ...readPoint(tile.data, classes.data, area), time };
          } catch {
            logger?.event('live_feed_unavailable', { feed: 'rainfall' });
          }
        }
      }
      return liveEnvelope(rainfallFeed, frames && { ...frames, data: { ...frames.data, point } }, rainfallFreshness, now());
    },
  };
}
