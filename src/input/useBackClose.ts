import { useEffect, useRef } from 'react'

// The apk's back button walks the page's own history, and the app is one entry: without a pushed
// entry per panel, back on an open panel leaves the book instead of closing it.
export function useBackClose(open: boolean, close: () => void) {
  const latest = useRef(close)
  const shown = useRef(open)
  const token = useRef('')
  latest.current = close
  shown.current = open

  useEffect(() => {
    if (!open) return
    if (!token.current) token.current = 'panel-' + Math.random().toString(36).slice(2)
    const mine = token.current
    // StrictMode runs this effect twice on the way in; the second run must not push a second entry.
    if (history.state?.panel !== mine) history.pushState({ panel: mine }, '')
    const pop = () => latest.current()
    addEventListener('popstate', pop)
    return () => {
      removeEventListener('popstate', pop)
      // Closed by its own button rather than by back, so the entry it pushed is ours to take out.
      if (!shown.current && history.state?.panel === mine) history.back()
    }
  }, [open])
}
