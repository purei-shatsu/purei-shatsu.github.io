import { useEffect, useState } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { extractPageContent, type PageContent, type Rect } from '../pdf/reflow'
import { Page } from './Page'

type Props = {
  doc: PDFDocumentProxy
  pageNumber: number
  width: number
  textSize: number
  onContent: (pageNumber: number, content: PageContent | null) => void
  onReady: (pageNumber: number, has: boolean) => void
}

export function ReflowPage({ doc, pageNumber, width, textSize, onContent, onReady }: Props) {
  const [content, setContent] = useState<PageContent | null | undefined>(undefined)

  useEffect(() => {
    let cancelled = false
    extractPageContent(doc, pageNumber).then((result) => {
      if (cancelled) return
      setContent(result)
      onContent(pageNumber, result)
      // A page with no text hands over to the image renderer, which reports its own size.
      if (result) onReady(pageNumber, true)
    })
    return () => {
      cancelled = true
      onReady(pageNumber, false)
    }
  }, [doc, pageNumber, onContent, onReady])

  if (content === undefined) return null
  if (content === null)
    return <Page doc={doc} pageNumber={pageNumber} width={width} onReady={onReady} />

  return (
    <div className="reflow" style={{ fontSize: textSize }}>
      {content.blocks.map((block, index) =>
        block.kind === 'text' ? (
          <p
            key={index}
            className={block.center ? 'reflow-text centered' : 'reflow-text'}
            style={{ fontSize: `${block.em}em` }}
          >
            {block.text}
          </p>
        ) : (
          <Figure
            key={index}
            doc={doc}
            pageNumber={pageNumber}
            rect={block.rect}
            pageWidth={content.pageWidth}
            width={width}
          />
        )
      )}
    </div>
  )
}

type FigureProps = {
  doc: PDFDocumentProxy
  pageNumber: number
  rect: Rect
  pageWidth: number
  width: number
}

// Figures keep their share of the page width, so text size never pushes one past the screen.
function Figure({ doc, pageNumber, rect, pageWidth, width }: FigureProps) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const drawn = Math.min(width, (rect.width / pageWidth) * width)

  useEffect(() => {
    if (!canvas || drawn === 0) return
    let task: RenderTask | null = null
    let cancelled = false

    doc.getPage(pageNumber).then((page) => {
      if (cancelled) return
      const scale = ((drawn / rect.width) * devicePixelRatio)
      const viewport = page.getViewport({ scale, offsetX: -rect.x * scale, offsetY: -rect.y * scale })
      canvas.width = Math.ceil(rect.width * scale)
      canvas.height = Math.ceil(rect.height * scale)
      task = page.render({ canvas, viewport })
      task.promise.catch((err) => {
        if (err?.name !== 'RenderingCancelledException') throw err
      })
    })

    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [doc, pageNumber, rect, drawn, canvas])

  return (
    <canvas
      ref={setCanvas}
      className="reflow-figure"
      style={{ width: drawn, aspectRatio: `${rect.width} / ${rect.height}` }}
    />
  )
}
