// The dev server, started only if it is not already up - the launcher and the simulator open
// a window on the same port, and the one started second must not try to bind it again.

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

export async function serve(port, mode) {
  if (await listening(port)) return null
  console.log('Starting the dev server...')
  // Vite's own entry rather than "npm run dev": through a shell it is cmd wrapping npm wrapping
  // node, and killing that chain only ever reaches the outermost cmd.
  const bin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js')
  const args = mode ? [bin, '--mode', mode] : [bin]
  const vite = spawn(process.execPath, args, { cwd: root, stdio: 'ignore', windowsHide: true })
  // Its own output goes nowhere, so a server that dies on startup would otherwise leave the
  // launcher's log saying only that one was being started.
  vite.on('exit', (code) => console.log('The dev server exited with ' + code + '.'))

  // A cold start here takes the best part of a minute, and giving up early reads as a launch
  // that failed for no stated reason.
  for (let i = 0; i < 900; i++) {
    await sleep(100)
    if (await listening(port)) return vite
  }
  throw new Error('the dev server never came up on port ' + port)
}
