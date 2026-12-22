const VERSION = '9f9cbd3e264f';
const SHELL = 'study-shell-' + VERSION, FILES = 'study-files-v1', LIBS = 'study-libs-v1';
const CORE = ['./', 'index.html', 'config.js', 'cloud.js', 'manifest.webmanifest'];
const ASSETS = ['fonts/fonts.css', 'icons/icon-192.png', 'icons/apple-touch-icon.png', 'vendor/supabase.js'];
const LIB_HOSTS = ['cdn.jsdelivr.net', 'unpkg.com'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const shell = await caches.open(SHELL), files = await caches.open(FILES);
    await Promise.all(CORE.map((u) => shell.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await Promise.all(ASSETS.map((u) => files.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    try {
      const css = await (await fetch('fonts/fonts.css', { cache: 'reload' })).text();
      const fonts = Array.from(css.matchAll(/url\(([^)]+)\)/g), (m) => 'fonts/' + m[1].replace(/['"]/g, ''));
      await Promise.all(fonts.map((u) => files.add(u).catch(() => {})));
    } catch (err) { /* шрифты докачаются, когда понадобятся */ }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.indexOf('study-shell-') === 0 && k !== SHELL).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function fromShell(req) {
  const c = await caches.open(SHELL);
  return (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? (await c.match('index.html')) || (await c.match('./')) : undefined);
}
async function networkFirst(req, name) {
  const c = await caches.open(name || SHELL);
  const net = fetch(req).then((res) => {
    if (res && res.ok) c.put(req.mode === 'navigate' ? 'index.html' : req, res.clone());
    return res;
  });
  const late = new Promise((r) => setTimeout(r, 4000, null));
  try {
    const res = await Promise.race([net, late]);
    if (res) return res;
  } catch (err) { /* нет сети */ }
  const hit = name ? await c.match(req) : await fromShell(req);
  if (hit) return hit;
  return net;
}
async function staleWhileRevalidate(req) {
  const c = await caches.open(FILES);
  const hit = (await c.match(req)) || (await caches.match(req));
  const net = fetch(req).then((res) => { if (res && res.ok) c.put(req, res.clone()); return res; });
  if (hit) { net.catch(() => {}); return hit; }
  return net;
}
async function cacheFirst(req) {
  const c = await caches.open(LIBS);
  const hit = await c.match(req.url);
  if (hit) return hit;
  let res;
  try { res = await fetch(req.url, { mode: 'cors', credentials: 'omit' }); } catch (err) { return fetch(req); }
  if (res && res.ok) c.put(req.url, res.clone());
  return res && res.ok ? res : fetch(req);
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    const scope = new URL(self.registration.scope).pathname, rest = url.pathname.slice(scope.length);
    if (/^(index\.html)?$/.test(rest) || /^(config\.js|cloud\.js|manifest\.webmanifest)$/.test(rest)) e.respondWith(networkFirst(req));
    else if (req.mode === 'navigate') return;
    else if (/^(fonts|icons|vendor)\//.test(rest)) e.respondWith(staleWhileRevalidate(req));
    else if (/^figs\//.test(rest)) e.respondWith(networkFirst(req, FILES));
    return;
  }
  if (LIB_HOSTS.indexOf(url.hostname) >= 0) e.respondWith(cacheFirst(req));
});
