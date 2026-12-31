// Guarda os arquivos do app para funcionar sem internet.
const CACHE = 'caixa-pizzaria-v8';
const FILES = ['./', 'index.html', 'css/styles.css', 'js/db.js', 'js/pdf.js', 'js/app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'img/coca-15l.jpg', 'img/coca-2l.jpg', 'img/rochedo-1l.jpg', 'img/rochedo-2l.jpg', 'img/combo-2g-p.jpg', 'img/combo-2g-r2.jpg', 'img/combo-2g.jpg', 'img/combo-2m-r1.jpg', 'img/combo-2m.jpg', 'img/combo-g-m-r2.jpg', 'img/combo-g-m.jpg', 'img/combo-g-p-r1.jpg', 'img/combo-g-p.jpg', 'img/combo-g-r1.jpg', 'img/combo-m-r1.jpg', 'img/combo-p-r1.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Rede primeiro (pega atualizaÃ§Ãµes), cache se estiver sem internet.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});
