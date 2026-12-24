// Just enough of the DevTools protocol to drive a Chrome of our own: a client WebSocket
// (RFC 6455, text frames only, which is all CDP is) and the launch that hands back its port.
// Nothing here ever looks for Chrome by process name - the user has their own browser open.

import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

export const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function connect(url) {
  const parsed = new URL(url)
  const key = crypto.randomBytes(16).toString('base64')
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Key': key,
        'Sec-WebSocket-Version': '13',
      },
    })
    req.on('error', reject)
    req.on('upgrade', (res, socket) => {
      socket.setNoDelay(true)
      const pending = new Map()
      const events = new Map()
      let next = 1
      let buffer = Buffer.alloc(0)

      socket.on('data', (chunk) => {
        buffer = Buffer.concat([buffer, chunk])
        while (true) {
          if (buffer.length < 2) return
          const opcode = buffer[0] & 0x0f
          let length = buffer[1] & 0x7f
          let offset = 2
          if (length === 126) {
            if (buffer.length < 4) return
            length = buffer.readUInt16BE(2)
            offset = 4
          } else if (length === 127) {
            if (buffer.length < 10) return
            length = Number(buffer.readBigUInt64BE(2))
            offset = 10
          }
          if (buffer.length < offset + length) return
          const payload = buffer.subarray(offset, offset + length)
          buffer = buffer.subarray(offset + length)
          if (opcode === 8) return socket.end()
          if (opcode !== 1) continue
          const message = JSON.parse(payload.toString('utf8'))
          const waiter = pending.get(message.id)
          if (waiter) {
            pending.delete(message.id)
            if (message.error) waiter.reject(new Error(waiter.method + ': ' + message.error.message))
            else waiter.resolve(message.result)
          } else if (events.has(message.method)) {
            const waiters = events.get(message.method)
            events.delete(message.method)
            for (const resolve of waiters) resolve(message.params)
          }
        }
      })

      function write(text) {
        const body = Buffer.from(text, 'utf8')
        const mask = crypto.randomBytes(4)
        let header
        if (body.length < 126) {
          header = Buffer.alloc(2)
          header[1] = 0x80 | body.length
        } else if (body.length < 65536) {
          header = Buffer.alloc(4)
          header[1] = 0x80 | 126
          header.writeUInt16BE(body.length, 2)
        } else {
          header = Buffer.alloc(10)
          header[1] = 0x80 | 127
          header.writeBigUInt64BE(BigInt(body.length), 2)
        }
        header[0] = 0x81
        const masked = Buffer.from(body)
        for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i % 4]
        socket.write(Buffer.concat([header, mask, masked]))
      }

      resolve({
        send(method, params, sessionId) {
          const id = next++
          const message = { id, method, params: params ?? {} }
          if (sessionId) message.sessionId = sessionId
          return new Promise((ok, no) => {
            pending.set(id, { resolve: ok, reject: no, method })
            write(JSON.stringify(message))
          })
        },
        once(method) {
          return new Promise((ok) => {
            if (!events.has(method)) events.set(method, [])
            events.get(method).push(ok)
          })
        },
        close() {
          socket.end()
        },
      })
    })
    req.end()
  })
}

// Opens about:blank rather than the app, so emulation can be in place before any of the
// page's own code runs - the reader decides whether it reflows at module load.
export async function launch(profile, extra) {
  fs.mkdirSync(profile, { recursive: true })
  const portFile = path.join(profile, 'DevToolsActivePort')
  if (fs.existsSync(portFile)) fs.unlinkSync(portFile)
  clearCrashMark(profile)

  const chrome = spawn(CHROME, [
    '--no-first-run',
    '--no-default-browser-check',
    '--mute-audio',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    ...extra,
  ], { stdio: 'ignore' })

  for (let i = 0; i < 150; i++) {
    await sleep(100)
    if (!fs.existsSync(portFile)) continue
    const lines = fs.readFileSync(portFile, 'utf8').split('\n')
    if (lines.length >= 2) {
      return { chrome, endpoint: 'ws://127.0.0.1:' + lines[0].trim() + lines[1].trim() }
    }
  }
  throw new Error('Chrome never opened a debugging port')
}

// Chrome marks a profile as crashed whenever it is killed rather than closed - the console
// window going away under it is enough - and opens on "Restore pages?" the next time. There
// is nothing of the user's to restore in a profile of ours, so the mark is cleared instead.
function clearCrashMark(profile) {
  const prefs = path.join(profile, 'Default', 'Preferences')
  if (!fs.existsSync(prefs)) return
  const settings = JSON.parse(fs.readFileSync(prefs, 'utf8'))
  if (settings.profile?.exit_type === 'Normal') return
  settings.profile.exit_type = 'Normal'
  fs.writeFileSync(prefs, JSON.stringify(settings))
}
