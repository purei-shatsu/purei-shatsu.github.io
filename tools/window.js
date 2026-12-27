// The reader in the Chrome the user already has open: the Drive sign-in wants the Google
// session and the saved address that only a real profile carries.
//
// That Chrome is already running, so the process spawned here hands the URL over and exits
// at once - it says nothing about the window. The page's own heartbeat to the dev server is
// what reports the book being closed (the reader mode in vite.config.ts), so this waits on
// the server rather than on a child of its own.

import { spawn } from 'node:child_process'
import { CHROME } from './cdp.js'
import { serve } from './serve.js'

async function main() {
  const port = Number(process.env.PORT ?? 5173)

  const vite = await serve(port, 'reader')
  spawn(CHROME, ['--app=http://localhost:' + port + '/'], { stdio: 'ignore', detached: true }).unref()

  if (!vite) return
  vite.on('exit', () => process.exit(0))
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
