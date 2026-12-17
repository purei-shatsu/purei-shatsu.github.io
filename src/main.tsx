import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

// A build served once on the dev server's port leaves a worker behind that then answers for
// the dev server's own modules, which pins the page to a stale, half-broken module graph.
if (import.meta.env.DEV && navigator.serviceWorker?.controller) {
  Promise.all([
    navigator.serviceWorker.getRegistrations().then((workers) => Promise.all(workers.map((worker) => worker.unregister()))),
    caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key)))),
  ]).then(() => location.reload())
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)

// Registered only in the build: cache-first against the dev server would serve yesterday's modules.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js')
  })
}
