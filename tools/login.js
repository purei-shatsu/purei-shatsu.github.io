// The reader in the Chrome the user already has open, which window.js deliberately avoids:
// the Drive sign-in wants the Google session and the saved address that only a real profile
// carries, and the app profile has neither.

import { spawn } from 'node:child_process'
import { CHROME } from './cdp.js'
import { serve } from './serve.js'

async function main() {
  const port = Number(process.env.PORT ?? 5173)

  const vite = await serve(port)
  spawn(CHROME, ['--app=http://localhost:' + port + '/'], { stdio: 'ignore', detached: true }).unref()

  if (!vite) return
  console.log('')
  console.log('Press Ctrl+C to stop the dev server.')
  process.stdin.resume()
  process.on('SIGINT', () => {
    vite.kill()
    process.exit(0)
  })
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
