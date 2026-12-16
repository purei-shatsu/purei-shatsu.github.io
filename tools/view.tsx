// Mounts the reader, or a single reflowed page, so either can be screenshotted headlessly:
// /tools/view.html?mode=reader|reflow&pdf=<url>&page=<n>&size=<px>&jump=<n>&first=<n>&last=<n>
import { createRoot } from 'react-dom/client'
import { getDocument } from 'pdfjs-dist'
import '../src/pdf/loadPdf'
import { Reader } from '../src/components/Reader'
import { ReflowPage } from '../src/components/ReflowPage'
import '../src/styles.css'

const params = new URLSearchParams(location.search)
const data = await (await fetch(params.get('pdf') ?? '/tools/sample.pdf')).arrayBuffer()
const doc = await getDocument({ data }).promise
const pageNumber = Number(params.get('page') ?? 1)
const jump: { current: ((page: number) => void) | null } = { current: null }
let reported = 0
// ?note=<text> drops a note on the page without going through the gesture, to see it drawn.
const wanted = params.get('note')
const notes = wanted ? [{ id: 'check', page: pageNumber, text: wanted, before: '', after: '', body: 'check' }] : []

createRoot(document.getElementById('root')!).render(
  params.get('mode') === 'reflow' ? (
    <div className="pages">
      <div className="page">
        <ReflowPage
          doc={doc}
          pageNumber={pageNumber}
          width={document.body.clientWidth}
          textSize={Number(params.get('size') ?? 18)}
          notes={notes}
          onContent={() => {}}
          onReady={() => {}}
          onSelect={() => {}}
          onOpenNote={() => {}}
        />
      </div>
    </div>
  ) : (
    <div className="app">
      <Reader
        doc={doc}
        onPageChange={(page) => (reported = page)}
        jump={jump}
        first={Number(params.get('first') ?? 1)}
        last={Number(params.get('last') ?? doc.numPages)}
        onMark={() => {}}
        notes={notes}
        onSaveNote={() => {}}
        onDeleteNote={() => {}}
      />
    </div>
  )
)

const target = Number(params.get('jump') ?? 0)
if (target) {
  setTimeout(() => jump.current?.(target), 1500)
  setTimeout(() => {
    const element = document.querySelector<HTMLElement>(`[data-page="${target}"]`)!
    const box = element.getBoundingClientRect()
    document.title = `coarse ${matchMedia('(pointer: coarse)').matches} reported ${reported} target top ${Math.round(box.top)} text ${
      element.innerText.replace(/\s+/g, ' ').slice(0, 40) || '(blank)'
    }`
  }, 6000)
}
