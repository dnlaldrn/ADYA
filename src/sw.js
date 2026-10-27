import {
  precacheAndRoute,
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
} from "workbox-precaching";
import { registerRoute, NavigationRoute } from "workbox-routing";
import { rangeKey, parseRange } from "./offline/tiles.js";
import { tileCachePrefix } from "./offline/bundle.js";
const mapHosts = [
  "tiles.openfreemap.org",
  "tiles.maps.eox.at",
  "gibs.earthdata.nasa.gov",
];

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL("/index.html")));

async function savedCopy(key) {
  for (const name of await caches.keys())
    if (name.startsWith(tileCachePrefix)) {
      const match = await (await caches.open(name)).match(key);
      if (match) return match;
    }
  return null;
}

// Map pieces: network first so online use stays current; the saved offline area answers when the network fails.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const archive =
    url.origin === self.location.origin &&
    url.pathname.startsWith("/hazard-products/");
  if (
    request.method !== "GET" ||
    (!archive && !mapHosts.includes(url.hostname))
  )
    return;
  event.respondWith(
    fetch(request).catch(async (error) => {
      const range = parseRange(request.headers.get("range"));
      const saved = await savedCopy(
        range ? rangeKey(request.url, ...range) : request.url,
      );
      if (saved) return saved;
      throw error;
    }),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});
