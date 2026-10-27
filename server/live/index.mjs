import { liveEnvelope } from '../../shared/live-contract.mjs';
import { createLiveCache, fetchText } from './cache.mjs';
import { satelliteFeed, satelliteFreshness, loadSatellite } from './satellite.mjs';
import { forecastFeed, forecastFreshness, loadForecast } from './forecast.mjs';

export function createLive({ fetchImpl = fetch, now = () => Date.now(), logger } = {}) {
  const get = createLiveCache({ now, onError: key => logger?.event('live_feed_unavailable', { feed: key.split(':')[0] }) });
  const text = url => fetchText(url, { fetchImpl });
  return {
    async satellite() {
      const entry = await get('satellite', satelliteFreshness.cadenceMs, () => loadSatellite(text, now()));
      return liveEnvelope(satelliteFeed, entry, satelliteFreshness, now());
    },
    // `area` must already be rounded (roundPoint).
    async forecast(area) {
      const entry = await get(`forecast:${area.lat2},${area.lon2}`, forecastFreshness.cadenceMs, () => loadForecast(text, area, now()));
      return liveEnvelope(forecastFeed, entry, forecastFreshness, now());
    },
  };
}
