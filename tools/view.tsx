// Mounts the reader, or a single reflowed page, so either can be screenshotted headlessly:
// /tools/view.html?mode=reader|reflow&pdf=<url>&page=<n>&size=<px>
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

createRoot(document.getElementById('root')!).render(
  params.get('mode') === 'reflow' ? (
    <div className="pages">
      <div className="page">
        <ReflowPage
          doc={doc}
          pageNumber={pageNumber}
          width={document.body.clientWidth}
          textSize={Number(params.get('size') ?? 18)}
          onContent={() => {}}
        />
      </div>
    </div>
  ) : (
    <div className="app">
      <Reader doc={doc} onPageChange={() => {}} jump={{ current: null }} />
    </div>
  )
)
