/* مخطط المذاكرة — service worker (offline shell). Scope is /planner/ only,
   so it never touches the AI app at the site root. */
const CACHE = 'planner-v4-9-8';
const FONTS = 'planner-fonts-v1';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './icon-180.png',
  './assets/shatr.mp3',
  './assets/batl.mp3',
  './assets/fonts.css',
  './assets/voice/miss.mp3'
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
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== FONTS && k.indexOf('planner-') === 0).map((k) => caches.delete(k))))
      .then(async () => {
        /* a worker that took over with an empty cache is useless offline: top it up now */
        try {
          const c = await caches.open(CACHE);
          const has = await c.match('./index.html');
          if (!has) {
            for (const u of ASSETS) {
              try {
                const res = await fetch(new Request(u, { cache: 'reload' }));
                if (res && res.status === 200) await c.put(u, res);
              } catch (err) {}
            }
          }
        } catch (err) {}
        await self.clients.claim();
      })
  );
});

function withTimeout(p, ms){
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    /* the digit fonts: keep them once, so the timer looks right with no network */
    if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
      e.respondWith(caches.open(FONTS).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()).catch(() => {});
          return res;
        } catch (err) { return Response.error(); }
      }));
    }
    return;
  }
  /* stay inside our own scope, wherever the app is hosted (it also runs from /) */
  if (url.pathname.indexOf(new URL(self.registration.scope).pathname) !== 0) return;

  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      /* The shell is always kept whole in the cache, so a dead network can never
         leave a blank page: try the network for at most 3s, then serve the copy. */
      const cached = await caches.match('./index.html') || await caches.match('./');
      try {
        const res = await withTimeout(fetch(req, { cache: 'no-store' }), 3000);
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
          return res;
        }
      } catch (err) {}
      return cached || Response.error();
    })());
    return;
  }

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => hit))
  );
});
