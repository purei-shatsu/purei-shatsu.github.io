const CACHE = 'book-reader-shell-v4'
const ROOT = new URL('./', self.registration.scope).pathname
const SHELL = [ROOT, ROOT + 'index.html', ROOT + 'manifest.webmanifest', ROOT + 'icon.svg']

// The hashed bundle names are only known to the build, so they are read back off index.html
// rather than listed here: without them the shell opens offline to a blank page.
async function precache() {
  const cache = await caches.open(CACHE)
  const html = await (await fetch(ROOT + 'index.html', { cache: 'reload' })).text()
  const assets = [...new Set(html.match(/[\w./-]*\/assets\/[\w.-]+/g) ?? [])]
  await cache.addAll([...SHELL, ...assets])
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache())
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return

  // Navigations fall back to the cached shell so the installed app opens offline.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(ROOT + 'index.html')))
    return
  }

  // Only the build's own files are cached. The dev server answers on the same origin with
  // modules whose URLs are reused as they change, and a cached copy of one freezes the app.
  const path = new URL(request.url).pathname
  if (!path.startsWith(ROOT + 'assets/') && !SHELL.includes(path)) return

  // The build's filenames carry their hash, so a cached one is never the wrong version.
  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ??
        fetch(request).then((response) => {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put(request, copy))
          return response
        })
    )
  )
})
