import { useEffect } from 'react'
import type { Edge } from '../storage/events'

type Props = {
  page: number
  x: number
  y: number
  first: number
  last: number
  pageCount: number
  onMark: (edge: Edge, page: number) => void
  onClose: () => void
}

export function PageMenu({ page, x, y, first, last, pageCount, onMark, onClose }: Props) {
  useEffect(() => {
    // pointerdown runs before the item's own click, so closing on it would unmount the button first.
    const close = (event: Event) => {
      if (!(event.target as Element).closest?.('.menu')) onClose()
    }
    const key = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('pointerdown', close)
    window.addEventListener('wheel', close, { passive: true })
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('wheel', close)
      window.removeEventListener('keydown', key)
    }
  }, [onClose])

  const pick = (edge: Edge, at: number) => {
    onMark(edge, at)
    onClose()
  }

  return (
    <div className="menu" style={{ left: x, top: y }} onContextMenu={(event) => event.preventDefault()}>
      <span className="menu-head">page {page}</span>
      {page <= last && (
        <button className="menu-item" onClick={() => pick('first', page)}>
          Mark as the first page of the book
        </button>
      )}
      {page >= first && (
        <button className="menu-item" onClick={() => pick('last', page)}>
          Mark as the last page of the book
        </button>
      )}
      {(first > 1 || last < pageCount) && (
        <button
          className="menu-item"
          onClick={() => {
            onMark('first', 1)
            pick('last', pageCount)
          }}
        >
          Reset to the whole PDF
        </button>
      )}
    </div>
  )
}
