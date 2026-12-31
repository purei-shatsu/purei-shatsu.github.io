// Drives the hover itself on a rendered page, which is the half the unit cases cannot reach:
// node tools/dump.js /tools/hover-check.html
import { createRoot } from 'react-dom/client'
import { getDocument } from 'pdfjs-dist'
import '../src/pdf/loadPdf'
import { Reader } from '../src/components/Reader'
import '../src/styles.css'

const out = document.getElementById('out')!
const lines: string[] = []
let failed = 0

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))

function is(what: string, got: string, want: string) {
  if (got !== want) failed++
  // Pushed only: the dump stops reading as soon as #out says anything, so it is written once at the end.
  lines.push(`${got === want ? 'ok  ' : 'FAIL'} ${what}: ${got}${got === want ? '' : ` (wanted ${want})`}`)
}

function spot(word: string) {
  for (const span of document.querySelectorAll<HTMLElement>('.text-layer span')) {
    const at = (span.textContent ?? '').indexOf(word)
    const node = span.firstChild
    if (at === -1 || !node) continue
    const range = document.createRange()
    range.setStart(node, at)
    range.setEnd(node, at + word.length)
    const box = range.getBoundingClientRect()
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, right: span.getBoundingClientRect().right }
  }
  return null
}

async function hover(x: number, y: number) {
  const target = document.elementFromPoint(x, y) ?? document.body
  target.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: x, clientY: y, bubbles: true }))
  // The dwell, plus the chunk fetch and the render it ends in.
  await sleep(2600)
  return document.querySelector('.word-tip')?.textContent ?? '(none)'
}

const data = await (await fetch('/tools/sample.pdf')).arrayBuffer()
const doc = await getDocument({ data }).promise
const jump: { current: ((page: number) => void) | null } = { current: null }

createRoot(document.getElementById('root')!).render(
  <div className="app">
    <Reader
      doc={doc}
      onPageChange={() => {}}
      jump={jump}
      first={1}
      last={doc.numPages}
      onMark={() => {}}
      notes={[]}
      onSaveNote={() => {}}
      onDeleteNote={() => {}}
    />
  </div>
)

for (let i = 0; i < 100 && !spot('tempo'); i++) await sleep(100)

const word = spot('tempo')
if (!word) {
  failed++
  lines.push('FAILED the page never laid its text out')
} else {
  const rested = await hover(word.x, word.y)
  is('resting on a word', rested.startsWith('tempo') ? 'tempo' : rested.slice(0, 40), 'tempo')
  lines.push('     ' + rested.slice(0, 120))

  const other = spot('obras')!
  const moved = await hover(other.x, other.y)
  is('moving to another word', moved.startsWith('obra') ? 'obra' : moved.slice(0, 40), 'obra')

  const margin = document.querySelector('.page-frame')!.getBoundingClientRect().right - 8
  is('resting in the margin', await hover(margin, word.y), '(none)')
}

lines.push(failed ? `FAIL ${failed} case(s)` : 'all cases pass')
out.textContent = lines.join('\n')
