/* Loria 的小屋 service worker 🍀
   克制缓存：静态资源 cache-first，页面 network-first，离线兜底。
   不缓存评论 API（跨域请求直接放行）。 */
const CACHE = 'loria-clover-v5';
const PRECACHE = ['/', '/offline.html', '/manifest.webmanifest',
  '/icons/icon-192.png', '/icons/icon-512.png',
  '/styles/pwa-refresh.css', '/scripts/pwa-refresh.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // 评论 API 等跨域不缓存

  if (url.pathname.startsWith('/.well-known/') ||
      url.pathname.startsWith('/agent-md/') || url.searchParams.has('q') ||
      ['/search-index.json','/openapi.json','/llms.txt'].includes(url.pathname) ||
      (request.headers.get('accept') || '').includes('text/markdown')) return;

  if (request.mode === 'navigate') {
    e.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(request, copy));
          return res;
        })
        .catch(async () => (await caches.match(request)) || caches.match('/offline.html'))
    );
    return;
  }

  const isCode = /\.(css|js)$/.test(url.pathname);
  if (isCode) {
    // CSS/JS network-first：主题更新立即生效，离线才用缓存
    e.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }
  e.respondWith(
    caches.match(request).then((hit) =>
      hit ||
      fetch(request).then((res) => {
        if (res.ok && /\.(png|jpg|jpeg|webp|svg|woff2?)$/.test(url.pathname)) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(request, copy));
        }
        return res;
      })
    )
  );
});
