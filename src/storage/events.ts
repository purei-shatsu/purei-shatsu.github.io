export type Envelope = { id: string; device: string; seq: number; at: number }

export type BookOpened = { type: 'book-opened'; bookId: string; name: string }
export type PositionSet = { type: 'position'; bookId: string; page: number }

export type Body = BookOpened | PositionSet
export type AppEvent = Envelope & Body

export type State = {
  book: { id: string; name: string } | null
  pages: Record<string, number>
}

// Logs arrive from several devices at once, so the fold has to be the same whatever order they land in.
export function fold(events: AppEvent[]): State {
  const state: State = { book: null, pages: {} }
  for (const event of [...events].sort(order)) {
    if (event.type === 'book-opened') state.book = { id: event.bookId, name: event.name }
    if (event.type === 'position') state.pages[event.bookId] = event.page
  }
  return state
}

function order(a: AppEvent, b: AppEvent) {
  return a.at - b.at || a.device.localeCompare(b.device) || a.seq - b.seq
}
