// Prints what the reflow extractor makes of a PDF, so paragraph joining can be checked
// without putting a window on screen: open /tools/reflow-check.html?pdf=<url> headlessly.
import { getDocument } from 'pdfjs-dist'
import '../src/pdf/loadPdf'
import { extractPageContent } from '../src/pdf/reflow'

const out = document.getElementById('out')!
const url = new URLSearchParams(location.search).get('pdf') ?? '/tools/sample.pdf'
const lines: string[] = []

try {
  const data = await (await fetch(url)).arrayBuffer()
  const doc = await getDocument({ data }).promise
  for (let pageNumber = 1; pageNumber <= Math.min(doc.numPages, 3); pageNumber++) {
    const content = await extractPageContent(doc, pageNumber)
    lines.push(`--- page ${pageNumber}`)
    if (!content) {
      lines.push('(no text: renders as the page image)')
      continue
    }
    lines.push(`body ${content.bodySize.toFixed(1)}pt, ${content.blocks.length} blocks`)
    for (const block of content.blocks) {
      lines.push(
        block.kind === 'text'
          ? `[em ${block.em.toFixed(2)}${block.center ? ' center' : ''}] ${block.text}`
          : `[figure ${Math.round(block.rect.width)}x${Math.round(block.rect.height)}]`
      )
    }
  }
} catch (err) {
  lines.push(`FAILED ${err instanceof Error ? err.message : String(err)}`)
}

out.textContent = lines.join('\n')
