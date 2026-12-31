import { useCallback, useEffect, useRef, useState } from 'react'
import { TextLayer, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist'
import { findRange, makeAnchor, type Anchor, type Note, type Span } from '../notes/anchor'
import { wordAround, type Word } from '../dict/word'
import { useDevicePixelRatio } from '../input/useDevicePixelRatio'

type Props = {
  doc: PDFDocumentProxy
  pageNumber: number
  width: number
  onReady: (pageNumber: number, has: boolean) => void
  notes?: Note[]
  onSelect?: (anchor: Anchor, at: { x: number; y: number }) => void
  onOpenNote?: (id: string, at: { x: number; y: number }) => void
  onWord?: (hit: { word: string; x: number; y: number } | null) => void
}

// How long the pointer has to rest on a word before it is looked up.
const DWELL = 2000

type Mark = { id: string; left: number; top: number; width: number; height: number }
type Spans = { text: string; divs: HTMLElement[]; starts: number[] }

export function Page({ doc, pageNumber, width, onReady, notes = [], onSelect, onOpenNote, onWord }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const spans = useRef<Spans | null>(null)
  const resting = useRef<{ start: number; timer: number } | null>(null)
  const [laid, setLaid] = useState(0)
  const ratio = useDevicePixelRatio()
  const [marks, setMarks] = useState<Mark[]>([])

  useEffect(() => {
    if (width === 0) return
    let task: RenderTask | null = null
    let text: TextLayer | null = null
    let cancelled = false

    doc.getPage(pageNumber).then(async (page) => {
      if (cancelled) return
      const unscaled = page.getViewport({ scale: 1 })
      const scale = width / unscaled.width
      const viewport = page.getViewport({ scale: scale * ratio })
      const element = canvas.current!
      element.width = Math.floor(viewport.width)
      element.height = Math.floor(viewport.height)
      onReady(pageNumber, true)
      task = page.render({ canvas: element, viewport })
      // cancel() rejects the render promise; only a real failure should surface.
      task.promise.catch((err) => {
        if (err?.name !== 'RenderingCancelledException') throw err
      })

      if (!onSelect) return
      const content = await page.getTextContent()
      if (cancelled) return
      const container = layer.current!
      container.replaceChildren()
      container.style.setProperty('--total-scale-factor', String(scale))
      text = new TextLayer({ textContentSource: content, container, viewport: page.getViewport({ scale }) })
      await text.render().catch((err) => {
        if (err?.name !== 'AbortException') throw err
      })
      if (cancelled) return
      spans.current = collect(text)
      setLaid((count) => count + 1)
    })

    return () => {
      cancelled = true
      spans.current = null
      onReady(pageNumber, false)
      task?.cancel()
      text?.cancel()
    }
  }, [doc, pageNumber, width, ratio, onReady, onSelect])

  useEffect(() => {
    const found = spans.current
    const box = frame.current
    if (!found || !box || laid === 0) {
      setMarks([])
      return
    }
    const origin = box.getBoundingClientRect()
    const drawn: Mark[] = []
    for (const note of notes) {
      const span = findRange(found.text, note)
      if (!span) continue
      // A range across a line break reports an empty rect at the break, which draws nothing.
      for (const rect of rectsOf(found, span).filter((rect) => rect.width > 0)) {
        drawn.push({
          id: note.id,
          left: rect.left - origin.left,
          top: rect.top - origin.top,
          width: rect.width,
          height: rect.height,
        })
      }
    }
    setMarks(drawn)
  }, [notes, laid])

  const report = useCallback(() => {
    const found = spans.current
    const container = layer.current
    const selection = getSelection()
    if (!found || !container || !selection || selection.isCollapsed) return
    const range = selection.getRangeAt(0)
    if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) return
    const start = offsetIn(found, range.startContainer, range.startOffset)
    const end = offsetIn(found, range.endContainer, range.endOffset)
    if (start === null || end === null || end <= start) return
    const box = range.getBoundingClientRect()
    onSelect!(makeAnchor(pageNumber, found.text, { start, end }), {
      x: box.left + box.width / 2,
      y: box.top,
    })
  }, [onSelect, pageNumber])

  const forget = useCallback(() => {
    if (!resting.current) return
    clearTimeout(resting.current.timer)
    resting.current = null
    onWord!(null)
  }, [onWord])

  useEffect(() => forget, [forget])

  const rest = useCallback(
    (event: React.PointerEvent) => {
      const found = spans.current
      if (event.pointerType !== 'mouse' || !found) return
      const hit = !getSelection()?.isCollapsed ? null : wordUnder(found, event.clientX, event.clientY)
      if (hit && hit.start === resting.current?.start) return
      forget()
      if (!hit) return
      const { clientX: x, clientY: y } = event
      resting.current = {
        start: hit.start,
        timer: setTimeout(() => onWord!({ word: hit.word, x, y }), DWELL),
      }
    },
    [forget, onWord]
  )

  const open = useCallback(
    (event: React.MouseEvent) => {
      if (!onOpenNote || !getSelection()?.isCollapsed) return
      const origin = frame.current!.getBoundingClientRect()
      const x = event.clientX - origin.left
      const y = event.clientY - origin.top
      const hit = marks.find(
        (mark) => x >= mark.left && x <= mark.left + mark.width && y >= mark.top && y <= mark.top + mark.height
      )
      if (hit) onOpenNote(hit.id, { x: event.clientX, y: event.clientY })
    },
    [marks, onOpenNote]
  )

  return (
    <div
      className="page-frame"
      ref={frame}
      onPointerUp={onSelect && report}
      onClick={open}
      onPointerMove={onWord && rest}
      onPointerDown={onWord && forget}
      onPointerLeave={onWord && forget}
    >
      <canvas ref={canvas} className="page-canvas" />
      {marks.map((mark, index) => (
        <div
          key={index}
          className="note-mark"
          data-note={mark.id}
          style={{ left: mark.left, top: mark.top, width: mark.width, height: mark.height }}
        />
      ))}
      <div className="text-layer" ref={layer} />
    </div>
  )
}

function collect(text: TextLayer): Spans {
  const strings = text.textContentItemsStr
  const starts: number[] = []
  let joined = ''
  for (const str of strings) {
    if (joined) joined += ' '
    starts.push(joined.length)
    joined += str
  }
  return { text: joined, divs: text.textDivs, starts }
}

function wordUnder(found: Spans, x: number, y: number): Word | null {
  const caret = document.caretPositionFromPoint(x, y)
  if (!caret) return null
  const offset = offsetIn(found, caret.offsetNode, caret.offset)
  if (offset === null) return null
  const hit = wordAround(found.text, offset)
  if (!hit) return null
  // The caret nearest the pointer is still a caret when the pointer is past the end of a line, so
  // without this the margin beside every line defines the word it ends on.
  const over = rectsOf(found, hit).some(
    (rect) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
  )
  return over ? hit : null
}

function rectsOf(found: Spans, span: Span) {
  const from = pointAt(found, span.start)
  const to = pointAt(found, span.end - 1)
  if (!from || !to) return []
  const range = document.createRange()
  range.setStart(from.node, from.offset)
  range.setEnd(to.node, to.offset + 1)
  return [...range.getClientRects()]
}

function pointAt(found: Spans, offset: number) {
  for (let i = 0; i < found.starts.length; i++) {
    const length = found.divs[i].textContent?.length ?? 0
    if (length > 0 && offset >= found.starts[i] && offset < found.starts[i] + length) {
      const node = found.divs[i].firstChild
      return node ? { node, offset: offset - found.starts[i] } : null
    }
  }
  return null
}

function offsetIn(found: Spans, node: Node, offset: number) {
  const element = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element)
  const index = found.divs.indexOf(element as HTMLElement)
  return index === -1 ? null : found.starts[index] + offset
}
