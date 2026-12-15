import { useCallback, useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Page } from './Page'

type Props = { doc: PDFDocumentProxy; onPageChange: (page: number) => void }

// How far outside the viewport, in viewport heights, a page is kept rendered.
const RENDER_MARGIN = '150% 0px'

export function Reader({ doc, onPageChange }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const column = useRef<HTMLDivElement>(null)
  const pages = useRef(new Map<number, HTMLElement>())
  const ratios = useRef(new Map<number, number>())
  const [width, setWidth] = useState(0)
  const [aspect, setAspect] = useState(1.414)
  const [rendered, setRendered] = useState<Set<number>>(new Set())

  const register = useCallback((pageNumber: number, element: HTMLElement | null) => {
    if (element) pages.current.set(pageNumber, element)
    else pages.current.delete(pageNumber)
  }, [])

  useEffect(() => {
    let cancelled = false
    doc.getPage(1).then((page) => {
      const viewport = page.getViewport({ scale: 1 })
      if (!cancelled) setAspect(viewport.height / viewport.width)
    })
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
        onPageChange(best)
      },
      { root, threshold: [0, 0.01, 0.25, 0.5, 0.75, 1] }
    )

    const nearby = new IntersectionObserver(
      (entries) => {
        setRendered((current) => {
          const next = new Set(current)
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

    for (const element of elements) {
      visibility.observe(element)
      nearby.observe(element)
    }
    return () => {
      visibility.disconnect()
      nearby.disconnect()
      ratios.current.clear()
    }
  }, [doc, onPageChange])

  return (
    <div className="reader" ref={scroller}>
      <div className="pages" ref={column}>
        {Array.from({ length: doc.numPages }, (_, index) => index + 1).map((pageNumber) => (
          <Page
            key={pageNumber}
            doc={doc}
            pageNumber={pageNumber}
            width={width}
            aspect={aspect}
            render={rendered.has(pageNumber)}
            register={register}
          />
        ))}
      </div>
    </div>
  )
}

function pageNumberOf(element: Element) {
  return Number((element as HTMLElement).dataset.page)
}
