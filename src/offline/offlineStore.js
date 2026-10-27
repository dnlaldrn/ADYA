import { readBundle, tileCachePrefix } from "./bundle.js";

const dbName = "adya-offline",
  storeName = "bundle",
  key = "current";

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run(mode, action) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const request = action(
        db.transaction(storeName, mode).objectStore(storeName),
      );
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export const offlineSupported = () =>
  typeof indexedDB !== "undefined" &&
  typeof caches !== "undefined" &&
  "serviceWorker" in navigator;

export const offlineStore = {
  save: (bundle) => run("readwrite", (store) => store.put(bundle, key)),
  // A corrupt or older-format bundle is deleted rather than shown.
  async get() {
    if (!offlineSupported()) return null;
    try {
      const raw = await run("readonly", (store) => store.get(key));
      const bundle = readBundle(raw);
      if (raw && !bundle) await run("readwrite", (store) => store.delete(key));
      return bundle;
    } catch {
      return null;
    }
  },
  async clear() {
    await run("readwrite", (store) => store.delete(key));
    for (const name of await caches.keys())
      if (name.startsWith(tileCachePrefix)) await caches.delete(name);
  },
};
