// The reader as its own window: Chrome in app mode, on its own profile, so it never lands
// as a tab in the browser the user already has open and keeps no address bar of its own.

import path from 'node:path'
import { launch } from './cdp.js'
import { serve } from './serve.js'

async function main() {
  const port = Number(process.env.PORT ?? 5173)
  const profile = path.join(process.env.LOCALAPPDATA, 'BookReader', 'chrome-app')

  const vite = await serve(port)
  const { chrome } = await launch(profile, ['--app=http://localhost:' + port + '/'])

  console.log('')
  console.log('Close the window to stop.')

  chrome.on('exit', () => {
    if (vite) vite.kill()
    process.exit(0)
  })
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
