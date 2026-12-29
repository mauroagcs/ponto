// Rede primeiro para a página (pega atualizações), cache primeiro para os demais arquivos.
const CACHE = 'meuponto-v2';
const ASSETS = ['./', 'index.html', 'manifest.json', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(new Promise(resolve => {
      let done = false;
      const fallback = () => caches.match('index.html').then(r => r || caches.match('./'));
      const t = setTimeout(() => { if (!done) { done = true; resolve(fallback()); } }, 2500);
      fetch(req).then(r => {
        if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put('index.html', copy)); }
        if (!done) { done = true; clearTimeout(t); resolve(r.ok ? r : fallback().then(c => c || r)); }   // página de erro do servidor: usa a cópia salva
      }).catch(() => { if (!done) { done = true; clearTimeout(t); resolve(fallback()); } });
    }));
    return;
  }
  e.respondWith(caches.match(req).then(r => r || fetch(req)));
});
