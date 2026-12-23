// Service Worker: caché del "app shell" para funcionamiento sin conexión.
// Cambia CACHE_VERSION en cada despliegue para que los clientes reciban la nueva versión.
const CACHE_VERSION = 'cs-v202612232054';
const SHELL = [
  './',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/icon.svg',
  './assets/letra/inter.woff2',
  './css/base.css',
  './css/components.css',
  './css/layout.css',
  './css/mobile.css',
  './css/pulse.css',
  './css/studio.css',
  './css/tokens.css',
  './css/views.css',
  './index.html',
  './js/core/app.js',
  './js/core/db.js',
  './js/core/events.js',
  './js/core/markdown.js',
  './js/core/schema.js',
  './js/core/settings.js',
  './js/core/store.js',
  './js/core/ui.js',
  './js/core/utils.js',
  './js/main.js',
  './js/services/ai.js',
  './js/services/analytics.js',
  './js/services/api.js',
  './js/services/assistant.js',
  './js/services/brand-sheet.js',
  './js/services/branddocs.js',
  './js/services/claudecode.js',
  './js/services/demo.js',
  './js/services/folder.js',
  './js/services/ideas.js',
  './js/services/inspiration.js',
  './js/services/methodology.js',
  './js/services/production.js',
  './js/services/prompts.js',
  './js/services/reels.js',
  './js/services/script-bridge.js',
  './js/services/scriptkit.js',
  './js/services/sync.js',
  './js/services/workflow.js',
  './js/version.js',
  './js/views/brand-docs.js',
  './js/views/brand-edit.js',
  './js/views/brands.js',
  './js/views/calendar.js',
  './js/views/content-edit.js',
  './js/views/content-idea.js',
  './js/views/content-publish.js',
  './js/views/content-record.js',
  './js/views/content-script.js',
  './js/views/content.js',
  './js/views/contents.js',
  './js/views/dashboard.js',
  './js/views/idea-inspiration.js',
  './js/views/idea-note.js',
  './js/views/ideas.js',
  './js/views/method.js',
  './js/views/recording.js',
  './js/views/results.js',
  './js/views/settings.js',
  './js/views/shared.js',
  './manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' evita que la precarga tome copias antiguas de la caché HTTP del navegador.
  event.waitUntil(caches.open(CACHE_VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Solo las versiones viejas de esta app: las demás de urouno.github.io guardan su copia en el mismo lugar
    await Promise.all(keys.filter((k) => k.startsWith('cs-v') && k !== CACHE_VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return; // POST a Apps Script / Gemini: siempre red
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // APIs externas: nunca se cachean
  // Abre siempre con la copia guardada: al instante, con buena señal, mala o ninguna, y sin mezclar archivos de dos
  // versiones. La nueva se descarga completa detrás y la app ofrece «Actualizar» (por eso hay que correr `npm run sw`).
  const esApp = req.mode === 'navigate' && (url.href.split(/[?#]/)[0] === self.registration.scope || url.pathname.endsWith('/index.html'));
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION);
    const cached = await cache.match(esApp ? './index.html' : req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok && req.mode !== 'navigate') cache.put(req, res.clone());
      return res;
    } catch {
      return new Response('Sin conexión', { status: 503, statusText: 'Offline' });
    }
  })());
});
