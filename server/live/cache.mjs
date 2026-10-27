// In-memory cache: refresh on demand once older than the cadence, share one
// in-flight provider request per key, and keep the last good value on failure.
export function createLiveCache({ now = () => Date.now(), onError = () => {}, maxEntries = 5000 } = {}) {
  const entries = new Map(), pending = new Map();
  return async function get(key, cadenceMs, load) {
    const entry = entries.get(key);
    if (entry && now() - Date.parse(entry.fetchedAt) < cadenceMs) return entry;
    if (!pending.has(key))
      pending.set(key, (async () => {
        try {
          const loaded = await load();
          const next = { ...loaded, fetchedAt: new Date(now()).toISOString() };
          entries.delete(key);
          // Bounded memory: one forecast entry per ~1 km cell would otherwise grow forever.
          if (entries.size >= maxEntries) entries.delete(entries.keys().next().value);
          entries.set(key, next);
          return next;
        } catch (error) {
          onError(key, error);
          return entries.get(key) ?? null;
        } finally {
          pending.delete(key);
        }
      })());
    return pending.get(key);
  };
}

export async function fetchText(url, { fetchImpl = fetch, timeoutMs = 8000, read = response => response.text() } = {}) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) throw new Error(`Upstream status ${response.status}`);
      return await read(response);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
