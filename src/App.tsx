import { useCallback, useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { loadPdf } from './pdf/loadPdf'
import { append, bookIdFor, getBook, keepOnly, putBook, readLog } from './storage/db'
import { fold, type Body, type Bounds, type Edge, type State } from './storage/events'
import { useSync } from './sync/useSync'
import { useBackClose } from './input/useBackClose'
import { useWakeLock } from './input/useWakeLock'
import type { Note } from './notes/anchor'
import { EMPTY, figures, todayIso, type Plan } from './plan/plan'
import { chapterStarts, findStop } from './plan/stops'
import { PlanScreen } from './components/PlanScreen'
import { Opener } from './components/Opener'
import { NotesScreen } from './components/NotesScreen'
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
  const [dayStart, setDayStart] = useState(1)
  const [stop, setStop] = useState<number | null>(null)
  const [notes, setNotes] = useState<Note[]>([])
  const [listing, setListing] = useState(false)
  const jump = useRef<((page: number, noteId?: string) => void) | null>(null)
  const bookId = useRef<string | null>(null)
  const restoring = useRef(false)
  const target = useRef(1)
  const written = useRef(1)
  const positions = useRef<Record<string, number>>({})
  const marked = useRef<Record<string, Bounds>>({})
  const started = useRef<Record<string, number>>({})
  const nights = useRef<Record<string, number>>({})
  const plans = useRef<Record<string, Plan>>({})
  const noted = useRef<Record<string, Record<string, Note>>>({})
  const count = useRef(1)

  const show = useCallback((opened: Book) => {
    const at = positions.current[opened.id] ?? 1
    const saved = marked.current[opened.id]
    const first = saved?.first ?? 1
    const last = saved?.last ?? opened.doc.numPages
    const night = nights.current[opened.id]
    bookId.current = opened.id
    count.current = opened.doc.numPages
    setBounds({ first, last })
    setPlan(plans.current[opened.id] ?? EMPTY)
    setPlanning(false)
    setListing(false)
    // A day with no start of its own gets one off the page yesterday ended on, the next one along.
    setDayStart(started.current[opened.id] ?? clamp(night === undefined ? at : night + 1, first, last))
    setStop(null)
    setNotes(Object.values(noted.current[opened.id] ?? {}))
    restoring.current = at > 1
    target.current = at
    written.current = at
    setPage(at)
    setBook(opened)
  }, [])

  const take = useCallback((state: State) => {
    positions.current = state.pages
    started.current = state.starts
    nights.current = state.nights
    marked.current = state.bounds
    plans.current = state.plans
    noted.current = state.notes
  }, [])

  // A log pulled from the other device lands under him while he reads, so it refreshes what can
  // change without moving him: the page he is on is only taken from the log when a book opens.
  const absorb = useCallback(async () => {
    const state = fold(await readLog())
    take(state)
    const id = bookId.current
    if (!id) {
      const stored = state.book && (await getBook(state.book.id))
      if (stored) show({ id: stored.id, name: stored.name, doc: await loadPdf(stored.bytes) })
      return
    }
    const saved = marked.current[id]
    setBounds({ first: saved?.first ?? 1, last: saved?.last ?? count.current })
    setPlan(plans.current[id] ?? EMPTY)
    setNotes(Object.values(noted.current[id] ?? {}))
  }, [show, take])

  const { linked, failed, stage, nudge, retry, link } = useSync(absorb)

  const closePlan = useCallback(() => setPlanning(false), [])
  const closeList = useCallback(() => setListing(false), [])
  useBackClose(planning, closePlan)
  useBackClose(listing, closeList)
  useWakeLock(book !== null && !planning && !listing)

  const record = useCallback(
    (body: Body) => {
      append(body)
      nudge()
    },
    [nudge]
  )

  const openFile = useCallback(
    async (file: File) => {
      setOpening(true)
      setError(null)
      try {
        const id = bookIdFor(file)
        const bytes = await file.arrayBuffer()
        await putBook({ id, name: file.name, bytes })
        await keepOnly(id)
        record({ type: 'book-opened', bookId: id, name: file.name })
        show({ id, name: file.name, doc: await loadPdf(bytes) })
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setOpening(false)
      }
    },
    [record, show]
  )

  // A book that no longer opens must not take the picker down with it: without this the
  // screen stays blank for good, with no way to choose another.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const state = fold(await readLog())
        take(state)
        const stored = state.book && (await getBook(state.book.id))
        if (stored && !cancelled) show({ id: stored.id, name: stored.name, doc: await loadPdf(stored.bytes) })
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      } finally {
        if (!cancelled) setBooting(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [show, take])

  const onPageChange = useCallback((reached: number) => {
    setPage(reached)
    if (restoring.current || !bookId.current || reached === written.current) return
    written.current = reached
    positions.current[bookId.current] = reached
    record({ type: 'position', bookId: bookId.current, page: reached })
  }, [])

  const setStart = useCallback((at: number) => {
    const id = bookId.current!
    const page = clamp(at, bounds.first, bounds.last)
    started.current[id] = page
    setDayStart(page)
    record({ type: 'session-start', bookId: id, date: todayIso(), page })
  }, [bounds, record])

  const mark = useCallback((edge: Edge, at: number) => {
    const id = bookId.current!
    marked.current[id] = { ...marked.current[id], [edge]: at }
    setBounds((currently) => ({ ...currently, [edge]: at }))
    record({ type: 'bound', bookId: id, edge, page: at })
  }, [])

  const setMeeting = useCallback((date: string) => {
    const id = bookId.current!
    plans.current[id] = { ...(plans.current[id] ?? EMPTY), meeting: date }
    setPlan(plans.current[id])
    record({ type: 'meeting', bookId: id, date })
  }, [])

  const toggleDay = useCallback((date: string, planned: boolean) => {
    const id = bookId.current!
    const current = plans.current[id] ?? EMPTY
    plans.current[id] = { ...current, days: { ...current.days, [date]: planned } }
    setPlan(plans.current[id])
    record({ type: 'reading-day', bookId: id, date, planned })
  }, [])

  const saveNote = useCallback((note: Note) => {
    const id = bookId.current!
    noted.current[id] = { ...noted.current[id], [note.id]: note }
    setNotes(Object.values(noted.current[id]))
    record({ type: 'note', bookId: id, note })
  }, [])

  const deleteNote = useCallback((noteId: string) => {
    const id = bookId.current!
    const { [noteId]: _removed, ...rest } = noted.current[id] ?? {}
    noted.current[id] = rest
    setNotes(Object.values(rest))
    record({ type: 'note-removed', bookId: id, noteId })
  }, [])

  // The seeded start is written down like any other, so every screen reads it instead of
  // working it out again and the next device over agrees with this one.
  useEffect(() => {
    const id = book?.id
    if (!id || started.current[id] !== undefined) return
    started.current[id] = dayStart
    record({ type: 'session-start', bookId: id, date: todayIso(), page: dayStart })
  }, [book, dayStart, record])

  // The stop is where the day's average lands once it is pulled onto the nearest chapter end,
  // so it moves with the plan and with where yesterday left off, not with the page on screen.
  useEffect(() => {
    if (!book) return
    const { perSession } = figures(plan, dayStart, bounds.first, bounds.last)
    if (perSession === null) {
      setStop(null)
      return
    }
    const from = Math.max(dayStart, bounds.first)
    let cancelled = false
    ;(async () => {
      const starts = await chapterStarts(book.doc)
      const reached = await findStop(book.doc, Math.min(bounds.last, from + perSession - 1), from, bounds.last, starts)
      if (!cancelled) setStop(reached)
    })()
    return () => {
      cancelled = true
    }
  }, [book, plan, dayStart, bounds])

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
        stop={stop}
        start={dayStart}
        onStart={setStart}
        onJump={(wanted) => jump.current?.(wanted)}
        onFile={openFile}
        onPlan={book ? () => setPlanning(true) : undefined}
        onNotes={book ? () => setListing(true) : undefined}
        linked={linked}
        failed={failed}
        onConnect={link}
        onRetry={retry}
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
          notes={notes}
          onSaveNote={saveNote}
          onDeleteNote={deleteNote}
        />
      ) : (
        <Opener onFile={openFile} opening={opening} error={error} linked={linked} stage={stage} failed={failed} />
      )}
      {/* The reader stays mounted under the plan, so coming back lands on the same line of the page. */}
      {book && listing && (
        <NotesScreen
          notes={notes}
          onOpen={(note) => {
            setListing(false)
            jump.current?.(note.page, note.id)
          }}
          onClose={closeList}
        />
      )}
      {book && planning && (
        <PlanScreen
          plan={plan}
          page={page}
          dayStart={dayStart}
          first={bounds.first}
          last={bounds.last}
          onMeeting={setMeeting}
          onToggle={toggleDay}
          onClose={closePlan}
        />
      )}
    </div>
  )
}

function clamp(page: number, first: number, last: number) {
  return Math.min(Math.max(page, first), last)
}
