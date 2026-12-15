import { useCallback, useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { loadPdf } from './pdf/loadPdf'
import { append, bookIdFor, getBook, keepOnly, putBook, readLog } from './storage/db'
import { fold, type Bounds, type Edge } from './storage/events'
import { EMPTY, type Plan } from './plan/plan'
import { PlanScreen } from './components/PlanScreen'
import { Opener } from './components/Opener'
import { Reader } from './components/Reader'
import { TopBar } from './components/TopBar'

type Book = { id: string; name: string; doc: PDFDocumentProxy }

export function App() {
  const [book, setBook] = useState<Book | null>(null)
  const [booting, setBooting] = useState(true)
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [bounds, setBounds] = useState({ first: 1, last: 1 })
  const [plan, setPlan] = useState<Plan>(EMPTY)
  const [planning, setPlanning] = useState(false)
  const jump = useRef<((page: number) => void) | null>(null)
  const bookId = useRef<string | null>(null)
  const restoring = useRef(false)
  const target = useRef(1)
  const written = useRef(1)
  const positions = useRef<Record<string, number>>({})
  const marked = useRef<Record<string, Bounds>>({})
  const plans = useRef<Record<string, Plan>>({})

  const show = useCallback((opened: Book) => {
    const at = positions.current[opened.id] ?? 1
    const saved = marked.current[opened.id]
    bookId.current = opened.id
    setBounds({ first: saved?.first ?? 1, last: saved?.last ?? opened.doc.numPages })
    setPlan(plans.current[opened.id] ?? EMPTY)
    setPlanning(false)
    restoring.current = at > 1
    target.current = at
    written.current = at
    setPage(at)
    setBook(opened)
  }, [])

  const openFile = useCallback(
    async (file: File) => {
      setOpening(true)
      setError(null)
      try {
        const id = bookIdFor(file)
        const bytes = await file.arrayBuffer()
        await putBook({ id, name: file.name, bytes })
        await keepOnly(id)
        await append({ type: 'book-opened', bookId: id, name: file.name })
        show({ id, name: file.name, doc: await loadPdf(bytes) })
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setOpening(false)
      }
    },
    [show]
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const state = fold(await readLog())
      positions.current = state.pages
      marked.current = state.bounds
      plans.current = state.plans
      const stored = state.book && (await getBook(state.book.id))
      if (stored && !cancelled) show({ id: stored.id, name: stored.name, doc: await loadPdf(stored.bytes) })
      if (!cancelled) setBooting(false)
    })()
    return () => {
      cancelled = true
    }
  }, [show])

  const onPageChange = useCallback((reached: number) => {
    setPage(reached)
    if (restoring.current || !bookId.current || reached === written.current) return
    written.current = reached
    positions.current[bookId.current] = reached
    append({ type: 'position', bookId: bookId.current, page: reached })
  }, [])

  const mark = useCallback((edge: Edge, at: number) => {
    const id = bookId.current!
    marked.current[id] = { ...marked.current[id], [edge]: at }
    setBounds((currently) => ({ ...currently, [edge]: at }))
    append({ type: 'bound', bookId: id, edge, page: at })
  }, [])

  const setMeeting = useCallback((date: string) => {
    const id = bookId.current!
    plans.current[id] = { ...(plans.current[id] ?? EMPTY), meeting: date }
    setPlan(plans.current[id])
    append({ type: 'meeting', bookId: id, date })
  }, [])

  const toggleDay = useCallback((date: string, planned: boolean) => {
    const id = bookId.current!
    const current = plans.current[id] ?? EMPTY
    plans.current[id] = { ...current, days: { ...current.days, [date]: planned } }
    setPlan(plans.current[id])
    append({ type: 'reading-day', bookId: id, date, planned })
  }, [])

  // The restore scroll crosses pages on its way, and those are not places he read to.
  useEffect(() => {
    if (!book || !restoring.current) return
    jump.current?.(target.current)
    const settled = window.setTimeout(() => {
      restoring.current = false
    }, 3000)
    return () => clearTimeout(settled)
  }, [book])

  // The browser opens a dropped PDF in place of the app unless both events are cancelled.
  useEffect(() => {
    const swallow = (event: DragEvent) => event.preventDefault()
    window.addEventListener('dragover', swallow)
    window.addEventListener('drop', swallow)
    return () => {
      window.removeEventListener('dragover', swallow)
      window.removeEventListener('drop', swallow)
    }
  }, [])

  return (
    <div className="app">
      <TopBar
        title={book ? book.name : 'Book Reader'}
        page={page}
        pageCount={book?.doc.numPages ?? 0}
        onJump={(wanted) => jump.current?.(wanted)}
        onFile={openFile}
        onPlan={book ? () => setPlanning(true) : undefined}
      />
      {booting ? null : book ? (
        <Reader
          key={book.id}
          doc={book.doc}
          onPageChange={onPageChange}
          jump={jump}
          first={bounds.first}
          last={bounds.last}
          onMark={mark}
        />
      ) : (
        <Opener onFile={openFile} opening={opening} error={error} />
      )}
      {/* The reader stays mounted under the plan, so coming back lands on the same line of the page. */}
      {book && planning && (
        <PlanScreen
          plan={plan}
          page={page}
          first={bounds.first}
          last={bounds.last}
          onMeeting={setMeeting}
          onToggle={toggleDay}
          onClose={() => setPlanning(false)}
        />
      )}
    </div>
  )
}
