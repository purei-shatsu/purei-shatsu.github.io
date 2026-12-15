// The dev server, started only if it is not already up - both launchers open a window on
// the same port, and the one started second must not try to bind it again.

import { spawn } from 'node:child_process'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { sleep } from './cdp.js'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

export function listening(port) {
  return new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1')
    socket.on('connect', () => { socket.destroy(); resolve(true) })
    socket.on('error', () => resolve(false))
  })
}

export async function serve(port) {
  if (await listening(port)) return null
  console.log('Starting the dev server...')
  const vite = spawn('npm', ['run', 'dev'], { cwd: root, stdio: 'ignore', shell: true })
  for (let i = 0; i < 300; i++) {
    await sleep(100)
    if (await listening(port)) return vite
  }
  throw new Error('the dev server never came up on port ' + port)
}
