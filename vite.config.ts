import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Only the DOM is typed here, and the shutdown below is the one thing that needs node.
declare const process: { exit(code: number): never }

// The reader window is the only reason this server runs, and Chrome gives no sign of that
// window closing, so the page reports in every couple of seconds and the server shuts itself
// down once it stops. Only the launcher asks for it, by mode; the simulator's server is left alone.
function autoClose(): Plugin {
  let last = 0
  return {
    name: 'reader-auto-close',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__alive', (_req, res) => {
        last = Date.now()
        res.end()
      })
      setInterval(() => {
        if (last && Date.now() - last > 6000) process.exit(0)
      }, 2000)
    },
    transformIndexHtml() {
      return [{ tag: 'script', children: "setInterval(() => fetch('/__alive'), 2000)", injectTo: 'body' }]
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'reader' ? [autoClose()] : [])],
  server: { host: true },
}))
