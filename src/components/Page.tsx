import { useEffect, useRef } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'

type Props = {
  doc: PDFDocumentProxy
  pageNumber: number
  width: number
  onReady: (pageNumber: number, has: boolean) => void
}

export function Page({ doc, pageNumber, width, onReady }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (width === 0) return
    let task: RenderTask | null = null
    let cancelled = false

    doc.getPage(pageNumber).then((page) => {
      if (cancelled) return
      const unscaled = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: (width / unscaled.width) * devicePixelRatio })
      const element = canvas.current!
      element.width = Math.floor(viewport.width)
      element.height = Math.floor(viewport.height)
      onReady(pageNumber, true)
      task = page.render({ canvas: element, viewport })
      // cancel() rejects the render promise; only a real failure should surface.
      task.promise.catch((err) => {
        if (err?.name !== 'RenderingCancelledException') throw err
      })
    })

    return () => {
      cancelled = true
      onReady(pageNumber, false)
      task?.cancel()
    }
  }, [doc, pageNumber, width, onReady])

  return <canvas ref={canvas} className="page-canvas" />
}
