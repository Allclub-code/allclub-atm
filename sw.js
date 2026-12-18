const cacheName = 'accu-v2.0.0-1'
const safe = [
  'offline.html',
  'assets/accu.svg',
  'assets/campus.svg',
  'assets/icons.svg',
  'assets/manrope.woff2',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'bank.css',
]
self.addEventListener('install', (event) =>
  event.waitUntil(caches.open(cacheName).then((c) => c.addAll(safe))),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('accu-v2.') && k !== cacheName).map((k) => caches.delete(k)),
        ),
      ),
  ),
)
self.addEventListener('fetch', (event) => {
  const r = event.request
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return
  if (r.mode === 'navigate') event.respondWith(fetch(r).catch(() => caches.match('offline.html')))
  else if (safe.some((file) => r.url === new URL(file, self.registration.scope).href))
    event.respondWith(fetch(r).catch(() => caches.match(r)))
})
