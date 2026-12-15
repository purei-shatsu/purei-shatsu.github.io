// The phone, on the PC: a Chrome window pinned to a phone's exact viewport, with touch
// emulation on so the reader takes the mobile path it takes on the phone - reflowed text,
// coarse pointer, taps and drags as touches - and tools/pinch.js standing in for the one
// gesture a mouse cannot make.
//
//   npm run sim                                  the window, dev server started if needed
//   npm run sim -- --pdf D:\Books\something.pdf  opened on a book, no file picker
//   node tools/simulator.js --shot out\phone.png --pdf book.pdf    headless, writes a PNG
//
// --shot never opens a window, which is how an agent checks its own work here.

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { connect, launch, sleep } from './cdp.js'

// A 1080 x 2340 phone at a 2.75 device pixel ratio. One place, so a different phone is
// one flag: --size 360x800 --dpr 3.
const SIZE = { width: 393, height: 851 }
const DPR = 2.75

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.dirname(here)

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name)
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback
}

function listening(port) {
  return new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1')
    socket.on('connect', () => { socket.destroy(); resolve(true) })
    socket.on('error', () => resolve(false))
  })
}

async function serve(port) {
  if (await listening(port)) return null
  console.log('Starting the dev server...')
  const vite = spawn('npm', ['run', 'dev'], { cwd: root, stdio: 'ignore', shell: true })
  for (let i = 0; i < 300; i++) {
    await sleep(100)
    if (await listening(port)) return vite
  }
  throw new Error('the dev server never came up on port ' + port)
}

async function main() {
  const port = Number(arg('port', '5173'))
  const shot = arg('shot', null)
  const pdf = arg('pdf', null)
  const [width, height] = arg('size', SIZE.width + 'x' + SIZE.height).split('x').map(Number)
  const dpr = Number(arg('dpr', String(DPR)))
  const profile = path.join(process.env.LOCALAPPDATA, 'BookReader', shot ? 'chrome-shot' : 'chrome-sim')

  const vite = await serve(port)
  const chromeArgs = shot
    ? ['--headless=new', '--disable-gpu', '--hide-scrollbars', 'about:blank']
    : ['--app=about:blank', '--window-size=' + (width + 16) + ',' + (height + 48)]

  const { chrome, endpoint } = await launch(profile, chromeArgs)
  const cdp = await connect(endpoint)

  const targets = await cdp.send('Target.getTargets')
  const page = targets.targetInfos.find((t) => t.type === 'page')
  const session = (await cdp.send('Target.attachToTarget', { targetId: page.targetId, flatten: true })).sessionId

  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: dpr, mobile: true
  }, session)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, session)
  // The mouse becomes a finger only where there is one. Headless it would also deadlock
  // Input.dispatchMouseEvent, and --shot drives the page through its own handlers anyway.
  if (!shot) {
    await cdp.send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' }, session)
  }
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: fs.readFileSync(path.join(here, 'pinch.js'), 'utf8')
  }, session)

  await cdp.send('Page.enable', {}, session)
  const loaded = cdp.once('Page.loadEventFired')
  await cdp.send('Page.navigate', { url: 'http://localhost:' + port + '/' }, session)
  await loaded

  if (pdf) await open(cdp, session, path.resolve(pdf))

  if (shot) {
    for (const step of steps()) await run(cdp, session, step)
    const out = path.resolve(shot)
    fs.mkdirSync(path.dirname(out), { recursive: true })
    const image = await cdp.send('Page.captureScreenshot', { format: 'png' }, session)
    fs.writeFileSync(out, Buffer.from(image.data, 'base64'))
    console.log(out + '  ' + width + 'x' + height + ' @' + dpr + '  ' + fs.statSync(out).size + ' bytes')
    await cdp.send('Browser.close').catch(() => {})
    cdp.close()
    chrome.unref()
    if (vite) vite.kill()
    return
  }

  console.log('')
  console.log('  ' + width + ' x ' + height + ' @ ' + dpr + ', touch emulation on.')
  console.log('  ctrl + wheel      pinch to zoom, anchored at the cursor')
  console.log('  drag              scroll, as a finger does')
  console.log('  tap               tap, as a finger does')
  console.log('')
  console.log('Close the window to stop.')

  // The overrides live on this connection, so the process has to outlive the window
  // rather than the other way round.
  cdp.onClose(() => {
    if (vite) vite.kill()
    process.exit(0)
  })
  chrome.on('exit', () => {
    if (vite) vite.kill()
    process.exit(0)
  })
}

// The reader takes a File, so the picker is filled rather than bypassed.
async function open(cdp, session, file) {
  if (!fs.existsSync(file)) throw new Error('no such file: ' + file)
  const handle = await cdp.send('Runtime.evaluate', {
    expression: until('input[type=file]'), awaitPromise: true
  }, session)
  await cdp.send('DOM.setFileInputFiles', { files: [file], objectId: handle.result.objectId }, session)
  // A .page is there as an empty placeholder straight away; drawn content is the wait.
  await cdp.send('Runtime.evaluate', { expression: until('.reflow, .page-canvas'), awaitPromise: true }, session)
}

// React mounts after the load event and the pages come out of a worker, so both the
// picker and the first page are waited for rather than slept on.
function until(selector) {
  return 'new Promise((resolve, reject) => { const started = Date.now(); const t = setInterval(() => {' +
    ' const found = document.querySelector(' + JSON.stringify(selector) + ');' +
    ' if (found) { clearInterval(t); resolve(found); }' +
    ' else if (Date.now() - started > 20000) { clearInterval(t); reject(new Error("never appeared: ' + selector + '")); }' +
    ' }, 50); })'
}

// --tap, --sleep, --eval and --pinch run in the order they are written, before the shot.
const ACTIONS = ['tap', 'sleep', 'eval', 'pinch', 'scroll']

function steps() {
  const found = []
  for (let i = 0; i < process.argv.length - 1; i++) {
    const name = process.argv[i].replace(/^--/, '')
    if (process.argv[i] !== name && ACTIONS.includes(name)) found.push({ name, value: process.argv[i + 1] })
  }
  return found
}

async function run(cdp, session, step) {
  if (step.name === 'sleep') return sleep(Number(step.value))
  const expression = {
    tap: 'document.querySelector(' + JSON.stringify(step.value) + ').click()',
    eval: step.value,
    pinch: 'simulatePinch(' + Number(step.value) + ')',
    scroll: 'document.querySelector(".reader").scrollTop = ' + Number(step.value)
  }[step.name]
  const result = await cdp.send('Runtime.evaluate', {
    expression, returnByValue: true, userGesture: true, awaitPromise: true
  }, session)
  if (result.exceptionDetails) throw new Error(step.name + ' ' + step.value + ': ' + result.exceptionDetails.exception.description)
  if (step.name === 'eval') console.log(step.value + '  ->  ' + JSON.stringify(result.result.value))
  await sleep(300)
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
