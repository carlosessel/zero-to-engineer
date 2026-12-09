// @ts-nocheck -- the build defines this file's globals (see the list below)
// The service worker: lets the site work with no connection.
// scripts/build-sw.mjs turns this into dist/sw.js, defining before it:
//   VERSION  a hash of the built site, different whenever anything changes
//   BASE     the site's base path, such as "/" or "/courses/"
//   SHELL    pages and files every learner gets on the first visit
//   ASSETS   the built CSS, JavaScript and fonts (/_astro/…)
// and the functions in sw-logic.mjs (CACHES, strategyFor, staleCaches, assetsIn).
//
// Pages are fetched from the network first, so a learner who is online always
// sees the latest version; the saved copy is used only when the network fails.
// A new version of the site is a new sw.js: it installs the new shell, takes
// over at once, and deletes the old shell and any assets no saved page uses.
/* global VERSION, BASE, SHELL, ASSETS, CACHES, strategyFor, staleCaches, assetsIn */

const OFFLINE = `${BASE}offline/`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(CACHES.shell(VERSION));
      await shell.addAll(SHELL);
      const assets = await caches.open(CACHES.assets);
      const missing = [];
      for (const url of ASSETS) if (!(await assets.match(url))) missing.push(url);
      await assets.addAll(missing);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of staleCaches(await caches.keys(), VERSION)) await caches.delete(name);
      // Keep the assets this version uses and those saved pages still refer to.
      const keep = new Set(ASSETS);
      const pages = await caches.open(CACHES.pages);
      for (const req of await pages.keys()) {
        const res = await pages.match(req);
        if (res && (res.headers.get('Content-Type') ?? '').includes('html')) for (const a of assetsIn(await res.text(), BASE)) keep.add(a);
      }
      const assets = await caches.open(CACHES.assets);
      for (const req of await assets.keys()) if (!keep.has(new URL(req.url).pathname)) await assets.delete(req);
      await self.clients.claim();
    })(),
  );
});

// The site is static: a query string (?q=…, ?course=…, Pagefind's ?ts=…) is read by
// the page's script and never changes the file, so files are saved and found without it.
const key = (request) => {
  const url = new URL(request.url);
  return url.origin + url.pathname;
};

async function fromCache(request) {
  for (const name of [CACHES.shell(VERSION), CACHES.pages, CACHES.assets]) {
    const hit = await (await caches.open(name)).match(key(request));
    if (hit) return hit;
  }
  return undefined;
}

async function save(name, request, res) {
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    await (await caches.open(name)).put(key(request), copy);
  }
}

async function networkFirst(event, isPage) {
  try {
    const res = await fetch(event.request);
    event.waitUntil(save(CACHES.pages, event.request, res));
    return res;
  } catch (err) {
    const saved = await fromCache(event.request);
    if (saved) return saved;
    if (isPage) {
      const offline = await fromCache(new Request(OFFLINE));
      if (offline) return offline;
    }
    throw err;
  }
}

async function cacheFirst(event) {
  const hit = await fromCache(event.request);
  if (hit) return hit;
  const res = await fetch(event.request);
  event.waitUntil(save(CACHES.assets, event.request, res));
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // other sites, such as a CDN, are left alone
  const strategy = strategyFor(url.pathname, BASE, request.mode === 'navigate');
  if (strategy === 'asset') event.respondWith(cacheFirst(event));
  else if (strategy) event.respondWith(networkFirst(event, strategy === 'page'));
});
