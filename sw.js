// Приложение открывается без интернета. Модель речи хранит listen.js в отдельном кэше.
const CACHE = 'dog-app-v3';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'logic.js', 'sprite.js', 'listen.js', 'voice.js', 'vosk.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'voice/dmitri.json', 'voice/dmitri.bin'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((ks) => Promise.all(ks.filter((k) => k.startsWith('dog-app-') && k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/model/')) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
