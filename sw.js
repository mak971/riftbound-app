/* Service worker : rend l'appli utilisable hors connexion. */
const VERSION = '2.3.0';
const SHELL = `rb-shell-${VERSION}`;
const IMG = 'rb-img-v1';
const FONTS = 'rb-fonts-v1';
const SHELL_FILES = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/arbiter.js', 'js/sync.js', 'js/changelog.js', 'js/meta.js', 'data/meta.json', 'js/vendor/supabase.mjs', 'manifest.webmanifest', 'data/cards.json', 'data/aliases.json',
  'data/rules/index.json', 'data/rules/core.json', 'data/rules/tournament.json', 'data/rules/docs.json', 'data/rules/rulings.json',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-512-maskable.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith('rb-shell-') && k !== SHELL).map((k) => caches.delete(k)),
  )).then(() => self.clients.claim()));
});

async function cacheFirst(cacheName, req) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
  return res;
}

// Fichiers de l'appli : on sert le cache tout de suite et on met à jour en arrière-plan.
async function staleWhileRevalidate(req) {
  const cache = await caches.open(SHELL);
  const hit = await cache.match(req, { ignoreSearch: true });
  const net = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await net) || (req.mode === 'navigate' ? cache.match('index.html') : Response.error());
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'cmsassets.rgpub.io' || (req.destination === 'image' && url.origin !== self.location.origin)) { e.respondWith(cacheFirst(IMG, req)); return; }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') { e.respondWith(cacheFirst(FONTS, req)); return; }
  if (url.origin === self.location.origin) e.respondWith(staleWhileRevalidate(req));
});
