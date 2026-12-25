// MINEAGO : garde le jeu sur l'appareil pour qu'il s'ouvre vite, et même sans connexion (partie solo).
// VERSION et FILES sont remplis par vite.config.js pendant « npm run build ».
const VERSION = '__VERSION__', FILES = ['__FILES__'], CACHE = 'mineago-' + VERSION;

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('mineago-') && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // La page vient du réseau si possible, pour toujours avoir la dernière version
  if (e.request.mode === 'navigate') return e.respondWith((async () => {
    try {
      const page = await fetch(e.request);
      if (page.ok) return page;
      throw new Error('Serveur indisponible');
    } catch (error) { return (await caches.match('./index.html')) || Response.error(); }
  })());
  e.respondWith((async () => (await caches.match(e.request, { ignoreSearch: true })) || fetch(e.request))());
});
