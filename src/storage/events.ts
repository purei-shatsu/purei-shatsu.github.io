import { EMPTY, startOfToday, type Plan } from '../plan/plan'
import type { Note } from '../notes/anchor'

export type Envelope = { id: string; device: string; seq: number; at: number }

export type BookOpened = { type: 'book-opened'; bookId: string; name: string }
export type PositionSet = { type: 'position'; bookId: string; page: number }
export type BoundSet = { type: 'bound'; bookId: string; edge: Edge; page: number }
export type MeetingSet = { type: 'meeting'; bookId: string; date: string }
export type ReadingDaySet = { type: 'reading-day'; bookId: string; date: string; planned: boolean }
export type NoteSet = { type: 'note'; bookId: string; note: Note }
export type NoteRemoved = { type: 'note-removed'; bookId: string; noteId: string }

export type Edge = 'first' | 'last'
export type Bounds = { first?: number; last?: number }

export type Body = BookOpened | PositionSet | BoundSet | MeetingSet | ReadingDaySet | NoteSet | NoteRemoved
export type AppEvent = Envelope & Body

export type State = {
  book: { id: string; name: string } | null
  pages: Record<string, number>
  starts: Record<string, number>
  bounds: Record<string, Bounds>
  plans: Record<string, Plan>
  notes: Record<string, Record<string, Note>>
}

// Logs arrive from several devices at once, so the fold has to be the same whatever order they land in.
export function fold(events: AppEvent[]): State {
  const state: State = { book: null, pages: {}, starts: {}, bounds: {}, plans: {}, notes: {} }
  const midnight = startOfToday()
  for (const event of [...events].sort(order)) {
    if (event.type === 'book-opened') state.book = { id: event.bookId, name: event.name }
    if (event.type === 'position') {
      state.pages[event.bookId] = event.page
      // Where today's session began: the last page of yesterday, or the first one of a book
      // picked up for the first time today.
      if (event.at < midnight || state.starts[event.bookId] === undefined) {
        state.starts[event.bookId] = event.page
      }
    }
    // Each edge is its own event, so marking one never writes the other back.
    if (event.type === 'bound') {
      state.bounds[event.bookId] = { ...state.bounds[event.bookId], [event.edge]: event.page }
    }
    if (event.type === 'meeting') state.plans[event.bookId] = { ...planOf(state, event.bookId), meeting: event.date }
    // One event per day, so ticking a day never rewrites the rest of the month.
    if (event.type === 'reading-day') {
      const plan = planOf(state, event.bookId)
      state.plans[event.bookId] = { ...plan, days: { ...plan.days, [event.date]: event.planned } }
    }
    // Writing a note again is how it is edited, so the last write of an id is the note.
    if (event.type === 'note') {
      state.notes[event.bookId] = { ...state.notes[event.bookId], [event.note.id]: event.note }
    }
    if (event.type === 'note-removed') {
      const { [event.noteId]: _removed, ...rest } = state.notes[event.bookId] ?? {}
      state.notes[event.bookId] = rest
    }
  }
  return state
}

function planOf(state: State, bookId: string): Plan {
  return state.plans[bookId] ?? EMPTY
}

function order(a: AppEvent, b: AppEvent) {
  return a.at - b.at || a.device.localeCompare(b.device) || a.seq - b.seq
}
