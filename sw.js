const CACHE_NAME = 'pablo-collazo-calc-v3';

// Assets que se pueden cachear de forma fiable (mismo origen o CORS habilitado)
const ASSETS_RELIABLE = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
];

// Fuentes de Google: se intentan cachear pero no bloquean la instalación
// Si fallan (sin red inicial), se servirán desde red en cada visita con red
const ASSETS_FONTS = [
  'https://fonts.googleapis.com/css2?family=Orbitron:wght@400;700;900&family=Share+Tech+Mono&family=Exo+2:wght@300;400;600;700&display=swap'
];

// Instalación — cachear assets fiables primero, fuentes en segundo plano
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      // Assets locales: fallo crítico si no se pueden cachear
      await cache.addAll(ASSETS_RELIABLE);
      // Fuentes externas: fallo silencioso (sin red en primera instalación)
      for (const url of ASSETS_FONTS) {
        try {
          const response = await fetch(url, { mode: 'cors' });
          if (response.ok) {
            await cache.put(url, response);
          }
        } catch {
          console.log('SW: fuentes no cacheadas sin red (se cargarán cuando haya conexión)');
        }
      }
    })
  );
  self.skipWaiting();
});

// Activación — limpiar caches antiguas
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// Fetch — estrategia diferenciada por tipo de recurso
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Fuentes de Google: network first con fallback a cache
  if (url.hostname.includes('fonts.g') || url.hostname.includes('fonts.googleapis')) {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Resto de recursos: cache first, network fallback
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        if (response && response.status === 200 && response.type !== 'opaque') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => {
        // Sin red y sin cache — devolver index como fallback para navegación
        if (event.request.destination === 'document') {
          return caches.match('./index.html');
        }
      });
    })
  );
});
