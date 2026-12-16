import { useEffect, useMemo, useRef, useState } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { extractPageContent, textOf, type PageContent, type Rect } from '../pdf/reflow'
import { findRange, makeAnchor, sentenceAt, type Anchor, type Note, type Span } from '../notes/anchor'
import { Page } from './Page'

type Props = {
  doc: PDFDocumentProxy
  pageNumber: number
  width: number
  textSize: number
  notes: Note[]
  onContent: (pageNumber: number, content: PageContent | null) => void
  onReady: (pageNumber: number, has: boolean) => void
  onSelect: (anchor: Anchor) => void
  onOpenNote: (id: string) => void
}

// Long enough that it never fires while a scroll is getting under way.
const LONG_PRESS = 420
const SLIP = 12

export function ReflowPage({
  doc,
  pageNumber,
  width,
  textSize,
  notes,
  onContent,
  onReady,
  onSelect,
  onOpenNote,
}: Props) {
  const [content, setContent] = useState<PageContent | null | undefined>(undefined)
  const press = useRef<{ timer: number; x: number; y: number } | null>(null)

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

  const page = useMemo(() => (content ? textOf(content) : null), [content])

  const ranges = useMemo(() => {
    if (!page) return []
    return notes
      .map((note) => ({ id: note.id, span: findRange(page.text, note) }))
      .filter((found): found is { id: string; span: Span } => found.span !== null)
  }, [notes, page])

  useEffect(() => () => clearTimeout(press.current?.timer), [])

  if (content === undefined) return null
  if (content === null)
    return <Page doc={doc} pageNumber={pageNumber} width={width} onReady={onReady} />

  const cancel = () => {
    clearTimeout(press.current?.timer)
    press.current = null
  }

  const start = (event: React.PointerEvent) => {
    cancel()
    const paragraph = (event.target as Element).closest<HTMLElement>('.reflow-text')
    if (!paragraph || !page) return
    const { clientX: x, clientY: y } = event
    const block = Number(paragraph.dataset.block)
    press.current = {
      x,
      y,
      timer: window.setTimeout(() => {
        press.current = null
        // Held over words that already carry a note: that note, rather than a second one over them.
        const mark = document.elementFromPoint(x, y)?.closest<HTMLElement>('.note-mark')
        if (mark) return onOpenNote(mark.dataset.note!)
        const spot = caretIn(paragraph, x, y)
        if (spot === null) return
        const text = content.blocks[block]
        if (text.kind !== 'text') return
        const sentence = sentenceAt(text.text, spot)
        const offset = page.offsets[block]
        onSelect(makeAnchor(pageNumber, page.text, { start: offset + sentence.start, end: offset + sentence.end }))
      }, LONG_PRESS),
    }
  }

  const move = (event: React.PointerEvent) => {
    const held = press.current
    if (held && (Math.abs(event.clientX - held.x) > SLIP || Math.abs(event.clientY - held.y) > SLIP)) cancel()
  }

  const lift = (event: React.PointerEvent) => {
    const tapped = press.current !== null
    cancel()
    const mark = (event.target as Element).closest<HTMLElement>('.note-mark')
    if (tapped && mark) onOpenNote(mark.dataset.note!)
  }

  return (
    <div
      className="reflow"
      style={{ fontSize: textSize }}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={lift}
      onPointerCancel={cancel}
      onContextMenu={(event) => event.preventDefault()}
    >
      {content.blocks.map((block, index) =>
        block.kind === 'text' ? (
          <p
            key={index}
            data-block={index}
            className={block.center ? 'reflow-text centered' : 'reflow-text'}
            style={{ fontSize: `${block.em}em` }}
          >
            {pieces(block.text, page!.offsets[index], ranges).map((piece, at) =>
              piece.id ? (
                <mark key={at} className="note-mark" data-note={piece.id}>
                  {piece.text}
                </mark>
              ) : (
                piece.text
              )
            )}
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

type Piece = { text: string; id?: string }

function pieces(text: string, offset: number, ranges: { id: string; span: Span }[]): Piece[] {
  const here = ranges
    .filter(({ span }) => span.end > offset && span.start < offset + text.length)
    .map(({ id, span }) => ({
      id,
      start: Math.max(0, span.start - offset),
      end: Math.min(text.length, span.end - offset),
    }))
    .sort((a, b) => a.start - b.start)

  const out: Piece[] = []
  let at = 0
  for (const range of here) {
    // Two notes over the same words: the first one keeps them, so the text is never written twice.
    if (range.start < at) continue
    if (range.start > at) out.push({ text: text.slice(at, range.start) })
    out.push({ text: text.slice(range.start, range.end), id: range.id })
    at = range.end
  }
  if (at < text.length) out.push({ text: text.slice(at) })
  return out
}

function caretIn(paragraph: HTMLElement, x: number, y: number) {
  const point = document.caretPositionFromPoint?.(x, y)
  const node = point?.offsetNode ?? document.caretRangeFromPoint?.(x, y)?.startContainer
  const offset = point?.offset ?? document.caretRangeFromPoint?.(x, y)?.startOffset
  if (!node || offset === undefined || !paragraph.contains(node)) return null
  let total = 0
  const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    if (walker.currentNode === node) return total + offset
    total += walker.currentNode.textContent!.length
  }
  return null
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
