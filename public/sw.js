// Service worker: permite instalar la app y abrirla aunque la señal sea débil.
const CACHE = 'metas2027-v3';
const ARCHIVOS = ['./', 'index.html', 'styles.css', 'app.js', 'config.js', 'manifest.webmanifest', 'favicon.png', 'logo.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Nunca guardar en caché los datos de las clientas (Supabase) ni peticiones que no sean GET
  if (e.request.method !== 'GET' || url.hostname.endsWith('supabase.co')) return;
  if (url.origin === location.origin) {
    // Primero la red (para recibir actualizaciones), si no hay señal, la copia guardada
    e.respondWith(
      fetch(e.request).then((r) => { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); return r; })
        .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
    );
  } else if (/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(url.hostname)) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); return res; })));
  }
});
