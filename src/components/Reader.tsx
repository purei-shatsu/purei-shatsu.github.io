import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Page } from './Page'
import { ReflowPage } from './ReflowPage'
import { extractPageContent, type PageContent } from '../pdf/reflow'
import { usePinchZoom } from '../input/usePinchZoom'

type Props = {
  doc: PDFDocumentProxy
  onPageChange: (page: number) => void
  jump: RefObject<((page: number) => void) | null>
}

// How far outside the viewport, in viewport heights, a page is kept rendered.
const RENDER_MARGIN = '150% 0px'
const TEXT_SIZE_KEY = 'book-reader-text-size'
const reflows = matchMedia('(pointer: coarse)').matches

export function Reader({ doc, onPageChange, jump }: Props) {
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
  const [rendered, setRendered] = useState<Set<number>>(new Set())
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

  jump.current = (pageNumber: number) => {
    pages.current.get(pageNumber)?.scrollIntoView()
  }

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
  }, [doc, onPageChange])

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
    <div className={reflows ? 'reader reflowing' : 'reader'} ref={scroller}>
      <div className="pages" ref={column}>
        {Array.from({ length: doc.numPages }, (_, index) => index + 1).map((pageNumber) => {
          const show = rendered.has(pageNumber) && width > 0
          return (
            <div
              key={pageNumber}
              className="page"
              data-page={pageNumber}
              ref={(el) => register(pageNumber, el)}
              style={show ? undefined : { height: placeholder(pageNumber) }}
            >
              {show &&
                (reflows ? (
                  <ReflowPage
                    doc={doc}
                    pageNumber={pageNumber}
                    width={width}
                    textSize={textSize}
                    onContent={remember}
                  />
                ) : (
                  <Page doc={doc} pageNumber={pageNumber} width={width} />
                ))}
            </div>
          )
        })}
      </div>
    </div>
  )

  function placeholder(pageNumber: number) {
    const measured = heights.current.get(pageNumber)
    if (measured) return measured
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
