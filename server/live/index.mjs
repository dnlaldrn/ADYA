import { liveEnvelope } from '../../shared/live-contract.mjs';
import { createLiveCache, fetchText } from './cache.mjs';
import { satelliteFeed, satelliteFreshness, loadSatellite } from './satellite.mjs';

export function createLive({ fetchImpl = fetch, now = () => Date.now(), logger } = {}) {
  const get = createLiveCache({ now, onError: feed => logger?.event('live_feed_unavailable', { feed }) });
  const text = url => fetchText(url, { fetchImpl });
  return {
    async satellite() {
      const entry = await get('satellite', satelliteFreshness.cadenceMs, () => loadSatellite(text, now()));
      return liveEnvelope(satelliteFeed, entry, satelliteFreshness, now());
    },
  };
}
