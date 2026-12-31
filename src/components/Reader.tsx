import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Page } from './Page'
import { PageMenu } from './PageMenu'
import { ReflowPage } from './ReflowPage'
import { extractPageContent, type PageContent } from '../pdf/reflow'
import { NoteBox } from './NoteBox'
import { WordTip } from './WordTip'
import { define, type Definition } from '../dict/lookup'
import { usePinchZoom } from '../input/usePinchZoom'
import { useBackClose } from '../input/useBackClose'
import type { Anchor, Note } from '../notes/anchor'
import { noteId } from '../storage/db'
import { chapterStarts, ending, type Ending } from '../plan/stops'
import type { Edge } from '../storage/events'

type Props = {
  doc: PDFDocumentProxy
  onPageChange: (page: number) => void
  jump: RefObject<((page: number, noteId?: string) => void) | null>
  first: number
  last: number
  onMark: (edge: Edge, page: number) => void
  notes: Note[]
  onSaveNote: (note: Note) => void
  onDeleteNote: (id: string) => void
}

// How far outside the viewport, in viewport heights, a page is kept rendered.
const RENDER_MARGIN = '150% 0px'
const TEXT_SIZE_KEY = 'book-reader-text-size'
// Enough of the menu's own size to keep it on screen when the click lands near an edge.
const MENU_WIDTH = 240
const MENU_HEIGHT = 100
const reflows = matchMedia('(pointer: coarse)').matches
const LABELS: Record<Ending, string> = { chapter: 'chapter ends here', blank: 'space left below' }
const EMPTY_NOTES: Note[] = []

type Spot = { x: number; y: number }

export function Reader({
  doc,
  onPageChange,
  jump,
  first: firstPage,
  last: lastPage,
  onMark,
  notes,
  onSaveNote,
  onDeleteNote,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const column = useRef<HTMLDivElement>(null)
  const pages = useRef(new Map<number, HTMLElement>())
  const ratios = useRef(new Map<number, number>())
  const heights = useRef(new Map<number, number>())
  const current = useRef(1)
  const anchor = useRef<{ page: number; fraction: number } | null>(null)
  const [width, setWidth] = useState(0)
  const [aspect, setAspect] = useState(1.414)
  const [first, setFirst] = useState<PageContent | null>(null)
  const [menu, setMenu] = useState<{ page: number; x: number; y: number } | null>(null)
  const [tip, setTip] = useState<{ definition: Definition; at: Spot } | null>(null)
  const wanted = useRef<string | null>(null)
  const [offer, setOffer] = useState<{ note: Note; x: number; y: number } | null>(null)
  const [editing, setEditing] = useState<{ note: Note; saved: boolean; at: Spot | null } | null>(null)
  const [rendered, setRendered] = useState<Set<number>>(new Set())
  const [endings, setEndings] = useState(new Map<number, Ending>())
  const asked = useRef(new Set<number>())
  const [ready, setReady] = useState<Set<number>>(new Set())
  const pending = useRef<number | null>(null)
  const reveal = useRef<string | null>(null)
  const settle = useRef(0)
  const [textSize, setTextSize] = useState(storedTextSize)
  const size = useRef(textSize)
  const base = useRef(textSize)
  size.current = textSize

  const register = useCallback((pageNumber: number, element: HTMLElement | null) => {
    if (element) pages.current.set(pageNumber, element)
    else pages.current.delete(pageNumber)
  }, [])

  const remember = useCallback((pageNumber: number, content: PageContent | null) => {
    if (pageNumber === 1 && content) setFirst(content)
  }, [])

  const markReady = useCallback((pageNumber: number, has: boolean) => {
    setReady((currently) => {
      if (currently.has(pageNumber) === has) return currently
      const next = new Set(currently)
      if (has) next.add(pageNumber)
      else next.delete(pageNumber)
      return next
    })
  }, [])

  // The note being written is drawn like any other, so the words are marked before it is saved.
  const onPage = useMemo(() => {
    const shown = editing ? [...notes.filter((note) => note.id !== editing.note.id), editing.note] : notes
    const grouped = new Map<number, Note[]>()
    for (const note of shown) grouped.set(note.page, [...(grouped.get(note.page) ?? []), note])
    return grouped
  }, [notes, editing])

  const select = useCallback((anchor: Anchor, at?: Spot) => {
    const note = { ...anchor, id: noteId(), body: '' }
    if (at) setOffer({ note, x: at.x, y: at.y })
    else setEditing({ note, saved: false, at: null })
  }, [])

  const openNote = useCallback(
    (id: string, at?: Spot) => {
      const note = notes.find((kept) => kept.id === id)
      if (note) setEditing({ note, saved: true, at: at ?? null })
    },
    [notes]
  )

  // Looking a word up has to wait for its chunk of the dictionary, by which time the pointer may
  // have moved on, and the hover that moved it already asked for nothing.
  const look = useCallback((hit: { word: string; x: number; y: number } | null) => {
    wanted.current = hit && hit.word
    if (!hit) return setTip(null)
    define(hit.word).then((definition) => {
      if (definition && wanted.current === hit.word) setTip({ definition, at: { x: hit.x, y: hit.y } })
    })
  }, [])

  // The tooltip is placed against the window, so the words it was opened on slide out from under it.
  useEffect(() => {
    if (!tip) return
    const drop = () => setTip(null)
    const root = scroller.current!
    root.addEventListener('scroll', drop, { passive: true })
    return () => root.removeEventListener('scroll', drop)
  }, [tip])

  useBackClose(editing !== null, close)

  // The button hangs over a selection on the page, so it goes as soon as the page moves under it.
  useEffect(() => {
    if (!offer) return
    const drop = (event: Event) => {
      if (!(event.target as Element).closest?.('.note-button')) setOffer(null)
    }
    window.addEventListener('pointerdown', drop)
    window.addEventListener('wheel', drop, { passive: true })
    return () => {
      window.removeEventListener('pointerdown', drop)
      window.removeEventListener('wheel', drop)
    }
  }, [offer])

  // Every page below the target is still a guessed height, so one scroll lands near it at best.
  // Keep pulling the target back to the top until the pages around it have settled on real heights.
  const align = useCallback(() => {
    const target = pending.current
    const root = scroller.current
    const element = target === null ? null : pages.current.get(target)
    if (!root || !element) return
    root.scrollTop = element.offsetTop
    // The marks only exist once the page has been laid out, so the note is looked for on every
    // alignment and the page top is where the jump rests until it turns up.
    const mark = reveal.current && element.querySelector<HTMLElement>(`[data-note="${reveal.current}"]`)
    if (!mark) return
    root.scrollTop += mark.getBoundingClientRect().top - root.getBoundingClientRect().top - root.clientHeight / 3
    reveal.current = null
    pending.current = null
  }, [])

  jump.current = (pageNumber: number, noteId?: string) => {
    pending.current = pageNumber
    reveal.current = noteId ?? null
    align()
    clearTimeout(settle.current)
    settle.current = window.setTimeout(() => {
      pending.current = null
      reveal.current = null
    }, 2500)
  }

  useLayoutEffect(() => {
    if (pending.current !== null) align()
  })

  useEffect(() => {
    const root = scroller.current!
    const release = () => {
      pending.current = null
      reveal.current = null
    }
    root.addEventListener('touchstart', release, { passive: true })
    root.addEventListener('wheel', release, { passive: true })
    return () => {
      root.removeEventListener('touchstart', release)
      root.removeEventListener('wheel', release)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    doc.getPage(1).then((page) => {
      const viewport = page.getViewport({ scale: 1 })
      if (!cancelled) setAspect(viewport.height / viewport.width)
    })
    if (reflows) extractPageContent(doc, 1).then((content) => !cancelled && setFirst(content))
    return () => {
      cancelled = true
    }
  }, [doc])

  useEffect(() => {
    const element = column.current!
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const root = scroller.current
    const elements = [...pages.current.values()]

    const visibility = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          ratios.current.set(pageNumberOf(entry.target), entry.intersectionRatio)
        }
        let best = 1
        let bestRatio = 0
        for (const [pageNumber, ratio] of [...ratios.current].sort((a, b) => a[0] - b[0])) {
          if (ratio > bestRatio) {
            best = pageNumber
            bestRatio = ratio
          }
        }
        current.current = best
        onPageChange(best)
      },
      { root, threshold: [0, 0.01, 0.25, 0.5, 0.75, 1] }
    )

    const nearby = new IntersectionObserver(
      (entries) => {
        setRendered((currently) => {
          const next = new Set(currently)
          for (const entry of entries) {
            const pageNumber = pageNumberOf(entry.target)
            if (entry.isIntersecting) next.add(pageNumber)
            else next.delete(pageNumber)
          }
          return next
        })
      },
      { root, rootMargin: RENDER_MARGIN }
    )

    const measure = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement
        // An element still on its estimated height would only measure the estimate back.
        if (!element.style.height) heights.current.set(pageNumberOf(element), element.offsetHeight)
      }
      if (pending.current !== null) align()
    })

    for (const element of elements) {
      visibility.observe(element)
      nearby.observe(element)
      measure.observe(element)
    }
    return () => {
      visibility.disconnect()
      nearby.disconnect()
      measure.disconnect()
      ratios.current.clear()
    }
  }, [doc, onPageChange, align])

  // Each page is judged as it comes into view rather than the book scanned up front, which would
  // read every page off the file before the first one showed.
  // Scrolling changes what is rendered every few frames, and a page claimed here is never
  // claimed again, so this run has to finish the pages it took even once another has started.
  useEffect(() => {
    const waiting = [...rendered].filter((pageNumber) => !asked.current.has(pageNumber))
    if (waiting.length === 0) return
    for (const pageNumber of waiting) asked.current.add(pageNumber)
    ;(async () => {
      const starts = await chapterStarts(doc)
      for (const pageNumber of waiting) {
        const kind = await ending(doc, pageNumber, starts)
        if (kind) setEndings((currently) => new Map(currently).set(pageNumber, kind))
      }
    })()
  }, [doc, rendered])

  // Zooming relays out every page, so hold the reader on the line it was already showing.
  useLayoutEffect(() => {
    const spot = anchor.current
    const root = scroller.current
    const element = spot && pages.current.get(spot.page)
    if (!spot || !root || !element) return
    root.scrollTop = element.offsetTop + spot.fraction * element.offsetHeight
  }, [textSize])

  usePinchZoom(scroller, reflows, {
    start: () => {
      const root = scroller.current!
      const element = pages.current.get(current.current)
      anchor.current = element
        ? {
            page: current.current,
            fraction: (root.scrollTop - element.offsetTop) / element.offsetHeight,
          }
        : null
      base.current = textSize
      heights.current.clear()
    },
    move: (factor) => setTextSize(clamp(base.current * factor)),
    end: () => localStorage.setItem(TEXT_SIZE_KEY, String(size.current)),
  })

  return (
    <>
      <div className={reflows ? 'reader reflowing' : 'reader'} ref={scroller}>
        <div className="pages" ref={column}>
          {Array.from({ length: doc.numPages }, (_, index) => index + 1).map((pageNumber) => {
            const show = rendered.has(pageNumber) && width > 0
            const sized = show && ready.has(pageNumber)
            return (
              <div
                key={pageNumber}
                className={marks(pageNumber)}
                data-page={pageNumber}
                ref={(el) => register(pageNumber, el)}
                onContextMenu={(event) => {
                  if (reflows) return
                  event.preventDefault()
                  setMenu({
                    page: pageNumber,
                    x: Math.min(event.clientX, innerWidth - MENU_WIDTH),
                    y: Math.min(event.clientY, innerHeight - MENU_HEIGHT),
                  })
                }}
                style={sized ? undefined : { height: placeholder(pageNumber), overflow: 'hidden' }}
              >
                {endings.has(pageNumber) && (
                  <span className={'page-end is-' + endings.get(pageNumber)}>
                    {LABELS[endings.get(pageNumber)!]}
                  </span>
                )}
                {show &&
                  (reflows ? (
                    <ReflowPage
                      doc={doc}
                      pageNumber={pageNumber}
                      width={width}
                      textSize={textSize}
                      notes={onPage.get(pageNumber) ?? EMPTY_NOTES}
                      onContent={remember}
                      onReady={markReady}
                      onSelect={select}
                      onOpenNote={openNote}
                    />
                  ) : (
                    <Page
                      doc={doc}
                      pageNumber={pageNumber}
                      width={width}
                      onReady={markReady}
                      notes={onPage.get(pageNumber) ?? EMPTY_NOTES}
                      onSelect={select}
                      onOpenNote={openNote}
                      onWord={look}
                    />
                  ))}
              </div>
            )
          })}
        </div>
      </div>
      {tip && <WordTip definition={tip.definition} at={tip.at} />}
      {offer && (
        <button
          className="note-button"
          style={{ left: Math.min(offer.x, innerWidth - 80), top: Math.max(8, offer.y - 44) }}
          onClick={() => {
            setEditing({ note: offer.note, saved: false, at: { x: offer.x, y: offer.y } })
            setOffer(null)
          }}
        >
          Note
        </button>
      )}
      {editing && (
        <NoteBox
          note={editing.note}
          saved={editing.saved}
          at={editing.at}
          onSave={(body) => {
            onSaveNote({ ...editing.note, body })
            close()
          }}
          onDelete={() => {
            onDeleteNote(editing.note.id)
            close()
          }}
          onClose={close}
        />
      )}
      {menu && (
        <PageMenu
          {...menu}
          first={firstPage}
          last={lastPage}
          onMark={onMark}
          onClose={() => setMenu(null)}
        />
      )}
    </>
  )

  function close() {
    setEditing(null)
    getSelection()?.removeAllRanges()
  }

  function marks(pageNumber: number) {
    const classes = ['page']
    if (pageNumber === firstPage) classes.push('is-first')
    if (pageNumber === lastPage) classes.push('is-last')
    if (endings.has(pageNumber)) classes.push('ends-' + endings.get(pageNumber))
    return classes.join(' ')
  }

  function placeholder(pageNumber: number) {
    const measured = heights.current.get(pageNumber)
    if (measured) return measured
    // Pages already laid out are a far better guess for the rest than any formula.
    const seen = [...heights.current.values()]
    if (seen.length > 0) return seen.reduce((total, value) => total + value, 0) / seen.length
    const fit = (width || 600) * aspect
    if (!reflows || !first) return fit
    // Reflowed text takes more lines and taller lines as it grows, so page height goes with the square.
    const ratio = textSize / Math.max(1, (first.bodySize * width) / first.pageWidth)
    return fit * ratio * ratio
  }
}

function storedTextSize() {
  const stored = Number(localStorage.getItem(TEXT_SIZE_KEY))
  return stored > 0 ? clamp(stored) : 18
}

function clamp(value: number) {
  return Math.min(400, Math.max(6, value))
}

function pageNumberOf(element: Element) {
  return Number((element as HTMLElement).dataset.page)
}
