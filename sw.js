/* مخطط المذاكرة — service worker (offline shell). Scope is /planner/ only,
   so it never touches the AI app at the site root. */
const CACHE = 'planner-v4-5-1';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './icon-180.png',
  './assets/shatr.mp3',
  './assets/batl.mp3'
];

self.addEventListener('install', (e) => {
  /* GitHub Pages answers some files with 206 (partial) and addAll refuses those,
     which used to kill the whole install and leave the app with no worker at all.
     Fetch each file on its own and keep whatever came back whole. */
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(ASSETS.map(async (u) => {
      try {
        const res = await fetch(new Request(u, { cache: 'reload' }));
        if (res && res.status === 200) await c.put(u, res);
      } catch (err) {}
    }));
    try { await self.skipWaiting(); } catch (err) {}
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.indexOf('planner-') === 0).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/planner/') !== 0) return;   // stay inside our own folder

  if (req.mode === 'navigate') {
    e.respondWith(
      /* GitHub Pages sends max-age=600 on index.html, so the browser cache
         would hand back the old shell. no-store keeps the HTML network-fresh. */
      fetch(req, { cache: 'no-store' }).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
        return res;
      }).catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => hit))
  );
});
