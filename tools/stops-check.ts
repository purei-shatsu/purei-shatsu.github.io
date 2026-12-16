// Prints where a session stop lands for a run of average targets, so the pull onto a chapter
// end can be checked on a real book: /tools/stops-check.html?pdf=<url>&from=40&to=60.
import { getDocument } from 'pdfjs-dist'
import '../src/pdf/loadPdf'
import { chapterStarts, findStop } from '../src/plan/stops'

const out = document.getElementById('out')!
const params = new URLSearchParams(location.search)
const url = params.get('pdf') ?? '/tools/sample.pdf'
const from = Number(params.get('from') ?? 40)
const to = Number(params.get('to') ?? 60)
const lines: string[] = []

try {
  const data = await (await fetch(url)).arrayBuffer()
  const doc = await getDocument({ data }).promise
  const starts = await chapterStarts(doc)
  lines.push(`${doc.numPages} pages, outline ${starts.length ? starts.join(',') : '(none)'}`)
  for (let target = from; target <= to; target++) {
    const stop = await findStop(doc, target, 1, doc.numPages, starts)
    lines.push(`average ${target} -> stop ${stop} (${stop - target >= 0 ? '+' : ''}${stop - target})`)
  }
} catch (err) {
  lines.push(`FAILED ${err instanceof Error ? err.message : String(err)}`)
}

out.textContent = lines.join('\n')
