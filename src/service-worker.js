/**
 * Service worker de l'application. C'est lui qui tient la promesse « 100 % hors
 * ligne » héritée de la version de bureau : après la première visite, tout est
 * en cache et l'application démarre sans réseau.
 *
 * Ce fichier n'est pas livré tel quel : le plugin `service-worker` de
 * `vite.config.ts` remplace les deux marqueurs ci-dessous par un nom de cache
 * versionné et par la liste réelle des fichiers construits, puis écrit le
 * résultat dans `dist/sw.js`. Un nouveau déploiement change donc le nom du
 * cache, ce qui invalide l'ancien d'un bloc — pas de mélange de versions.
 */

const CACHE = '__CACHE_NAME__'
const PRECACHE = __PRECACHE__

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      // Le nouveau worker prend la main sans attendre la fermeture des onglets.
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((name) => name !== CACHE).map((n) => caches.delete(n)))
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Une navigation doit toujours aboutir sur le document de l'application,
  // y compris hors ligne et quelle que soit l'URL demandée.
  if (request.mode === 'navigate') {
    event.respondWith(
      caches
        .match('./', { ignoreSearch: true })
        .then((cached) => cached || fetch(request))
        .catch(() => caches.match('./'))
    )
    return
  }

  // Cache d'abord : les fichiers construits portent une empreinte dans leur nom,
  // une réponse en cache est donc toujours la bonne réponse.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached
      return fetch(request).then((response) => {
        // On ne met en cache que ce qui a réellement abouti, jamais une erreur
        // ou une réponse opaque.
        if (response.ok && response.type === 'basic') {
          const copy = response.clone()
          void caches.open(CACHE).then((cache) => cache.put(request, copy))
        }
        return response
      })
    })
  )
})
