// Runs a check page in a Chrome of its own and prints what it wrote: node tools/dump.js
// /tools/sync-check.html. Headless on a throwaway profile, so it never puts up a window.
import os from 'node:os'
import path from 'node:path'
import { connect, launch, sleep } from './cdp.js'
import { serve } from './serve.js'

async function main() {
  const page = process.argv[2] ?? '/tools/sync-check.html'
  const port = Number(process.env.PORT ?? 5173)
  const profile = path.join(os.tmpdir(), 'book-reader-dump')

  const vite = await serve(port)
  const { chrome, endpoint } = await launch(profile, ['--headless=new', 'about:blank'])
  const browser = await connect(endpoint)
  const { targetId } = await browser.send('Target.createTarget', { url: 'http://localhost:' + port + page })
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true })

  let text = ''
  for (let i = 0; i < 100; i++) {
    const { result } = await browser.send(
      'Runtime.evaluate',
      { expression: "document.getElementById('out')?.textContent ?? ''", returnByValue: true },
      sessionId
    )
    text = result.value
    if (text && text !== 'running') break
    await sleep(200)
  }

  console.log(text || '(nothing came back)')
  browser.close()
  chrome.kill()
  if (vite) vite.kill()
  process.exit(/FAIL/.test(text) || !text ? 1 : 0)
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
