// sw.js — the service worker: fast repeat loads, and the game plays offline after the first visit.
//
//   The game's own files  -> one cache per VERSION, filled when the worker installs (every file in FILES), then served
//                            cache-first. A new deploy carries a new VERSION: its files are fetched fresh into a new cache
//                            while the old one keeps serving; the page moves over when it is safe (see src/pwa.js) and the
//                            old cache is deleted. Files are never mixed between two versions.
//   The CDN (three, rapier, the web fonts) -> their own cache, stale-while-revalidate, only responses CORS lets us read.
//   Music (mp3, range requests) and anything else -> straight to the network.
//
// VERSION and FILES are written by `node tools/build-sw.mjs` (the Pages workflow runs it on every deploy, with the commit
// as the version; run it by hand to test locally). Do not edit the two lines by hand.
/* build:begin */
const VERSION = '2f11725c8718';
const FILES = ["./","assets/music/tracks.json","icons/apple-touch-icon.png","icons/favicon-32.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-192.png","icons/maskable-512.png","index.html","manifest.json","src/audio.js","src/chartex.js","src/city.js","src/controller.js","src/crowd.js","src/districts/khaosan.js","src/districts/kstex.js","src/districts/sukhumvit.js","src/districts/suktex.js","src/hud.js","src/human.js","src/input.js","src/instances.js","src/kit.js","src/main.js","src/materials.js","src/parts.js","src/physics.js","src/post.js","src/probe.js","src/props.js","src/pwa.js","src/rivals.js","src/road.js","src/roster.js","src/score.js","src/settings.js","src/shoptex.js","src/somchai.js","src/textures.js","src/track.js","src/tracks/index.js","src/tracks/khaosan.js","src/tracks/sukhumvit.js","src/tracks/yaowarat.js","src/traffic.js","src/tuktuk.js","src/ui.js","src/vehicles.js","src/vehtex.js","src/yaba.js"];
/* build:end */
const SHELL = 'ut-shell-' + VERSION, CDN = 'ut-cdn-v1';
const CDN_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

const OPUS = new URL('opus/', self.registration.scope).pathname, inOpus = (c) => new URL(c.url).pathname.startsWith(OPUS);
let heal = false;
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    // cache: 'reload' = past the HTTP cache: this version's files, not whatever the browser kept from the last one
    await Promise.all(FILES.map(async (f) => {
      const r = await fetch(new Request(f, { cache: 'reload' }));
      if (!r.ok) throw new Error('precache ' + f + ' ' + r.status);
      await c.put(f, r);
    }));
    // a worker from before /opus/ existed answers that page with the game: when only /opus/ is open, take over at once
    const w = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (self.registration.active && w.length && w.every(inOpus)) { heal = true; await self.skipWaiting(); }
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('ut-shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
    if (heal) for (const c of await self.clients.matchAll({ type: 'window' })) if (inOpus(c)) c.navigate(c.url).catch(() => {});
  })());
});
// the page says when the waiting version may take over (it then reloads itself)
self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); else if (e.data === 'version' && e.source) e.source.postMessage({ version: VERSION }); });

const own = async (req, url) => {
  const c = await caches.open(SHELL);
  const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('index.html') : null);
  if (hit) return hit;
  const r = await fetch(req); // (a file the list missed: fetched, and kept for next time)
  if (r.ok && r.status === 200 && !/\.mp3$/.test(url.pathname)) c.put(req, r.clone()).catch(() => {});
  return r;
};
const cdn = async (req, e) => {
  const c = await caches.open(CDN), hit = await c.match(req);
  const fresh = fetch(req).then((r) => { if (r.ok && r.type !== 'opaque') c.put(req, r.clone()).catch(() => {}); return r; });
  if (!hit) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  return hit;
};
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.pathname.startsWith(OPUS)) return; // the comparison page looks after itself
  if (url.origin === self.location.origin) { if (url.pathname.startsWith(new URL(self.registration.scope).pathname)) e.respondWith(own(req, url)); }
  else if (CDN_HOSTS.includes(url.hostname)) e.respondWith(cdn(req, e));
});
