import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Only the DOM is typed here, and the shutdown below is the one thing that needs node.
declare const process: { exit(code: number): never }

// The reader window is the only reason this server runs, and the Chrome it opens in is the
// user's own, so there is no process to watch for the book being closed. Every open page
// holds an HMR socket instead, and that socket is pinged rather than counted: a window that
// goes away without closing it cleanly leaves one behind that never answers again. Only the
// launcher asks for this, by mode; the simulator's server is left alone.
function autoClose(): Plugin {
  let seen = false
  let gone = 0
  return {
    name: 'reader-auto-close',
    apply: 'serve',
    configureServer(server) {
      const answered = new WeakMap<object, boolean>()
      setInterval(() => {
        let live = 0
        for (const client of server.ws.clients) {
          const socket = client.socket
          if (answered.get(socket) === false) {
            socket.terminate()
            continue
          }
          answered.set(socket, false)
          socket.once('pong', () => answered.set(socket, true))
          socket.ping()
          live++
        }
        if (live > 0) {
          seen = true
          gone = 0
        } else if (seen) {
          if (!gone) gone = Date.now()
          else if (Date.now() - gone > 4000) process.exit(0)
        }
      }, 2000)
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'reader' ? [autoClose()] : [])],
  server: { host: true },
}))
