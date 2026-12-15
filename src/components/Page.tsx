import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'

type Props = {
  doc: PDFDocumentProxy
  pageNumber: number
  width: number
  aspect: number
  render: boolean
  register: (pageNumber: number, element: HTMLElement | null) => void
}

export function Page({ doc, pageNumber, width, aspect, render, register }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ownAspect, setOwnAspect] = useState<number | null>(null)

  useEffect(() => {
    if (!render || width === 0) return
    let task: RenderTask | null = null
    let cancelled = false

    doc.getPage(pageNumber).then((page) => {
      const unscaled = page.getViewport({ scale: 1 })
      setOwnAspect(unscaled.height / unscaled.width)
      if (cancelled) return
      const viewport = page.getViewport({ scale: (width / unscaled.width) * devicePixelRatio })
      const element = canvas.current!
      element.width = Math.floor(viewport.width)
      element.height = Math.floor(viewport.height)
      task = page.render({ canvas: element, viewport })
      // cancel() rejects the render promise; only a real failure should surface.
      task.promise.catch((err) => {
        if (err?.name !== 'RenderingCancelledException') throw err
      })
    })

    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [doc, pageNumber, width, render])

  const height = Math.round(width * (ownAspect ?? aspect))

  return (
    <div className="page" data-page={pageNumber} ref={(el) => register(pageNumber, el)} style={{ height }}>
      {render && <canvas ref={canvas} className="page-canvas" />}
    </div>
  )
}
