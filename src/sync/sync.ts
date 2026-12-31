import { deviceId, getBook, keepOnly, putBook, putEvents, readLog } from '../storage/db'
import { fold, type AppEvent, type State } from '../storage/events'
import * as drive from './drive'

const SEEN = 'book-reader-seen'
const PUSHED = 'book-reader-pushed'

export type Stage =
  | { kind: 'checking' }
  | { kind: 'downloading'; name: string; got: number; total: number | null }
  | { kind: 'done'; logs: number; book: string | null; file: boolean }

function logName(device: string) {
  return `log-${device}.ndjson`
}

// Drive replaces whole files, so a log the two devices shared would lose whichever uploaded
// first. Each device owns one file and only ever writes that one.
export async function sync(report?: (stage: Stage) => void): Promise<boolean> {
  report?.({ kind: 'checking' })
  const device = deviceId()
  const mine = logName(device)
  const parent = await drive.folder()
  const files = await drive.list(parent)
  const events = await readLog()

  const own = events.filter((event) => event.device === device)
  if (String(own.length) !== localStorage.getItem(PUSHED)) {
    const body = own.map((event) => JSON.stringify(event)).join('\n')
    await drive.upload(parent, files.find((file) => file.name === mine), mine, 'application/x-ndjson', body)
    localStorage.setItem(PUSHED, String(own.length))
  }

  const seen: Record<string, string> = JSON.parse(localStorage.getItem(SEEN) ?? '{}')
  const incoming: AppEvent[] = []
  for (const file of files) {
    if (!file.name.startsWith('log-') || file.name === mine || seen[file.id] === file.modifiedTime) continue
    const lines = (await drive.text(file.id)).split('\n').filter(Boolean)
    for (const line of lines) incoming.push(JSON.parse(line))
    seen[file.id] = file.modifiedTime
  }
  if (incoming.length) await putEvents(incoming)
  localStorage.setItem(SEEN, JSON.stringify(seen))

  const state = fold(incoming.length ? [...events, ...incoming] : events)
  const got = await carry(parent, files, state, report)
  report?.({
    kind: 'done',
    logs: files.filter((file) => file.name.startsWith('log-') && file.name !== mine).length,
    book: state.book?.name ?? null,
    file: files.some((file) => file.appProperties?.bookId === state.book?.id),
  })
  return incoming.length > 0 || got
}

// The PDF rides along with the log: the device that opened it uploads the bytes once, the other
// one finds them under the same book id and caches them.
async function carry(parent: string, files: drive.DriveFile[], state: State, report?: (stage: Stage) => void) {
  if (!state.book) return false
  const held = await getBook(state.book.id)
  const remote = files.find((file) => file.appProperties?.bookId === state.book!.id)
  if (held && !remote) {
    await drive.upload(parent, undefined, held.name, 'application/pdf', held.bytes, { bookId: held.id })
    return false
  }
  if (!held && remote) {
    const name = state.book.name
    const bytes = await drive.bytes(remote.id, (got, total) => report?.({ kind: 'downloading', name, got, total }))
    await putBook({ id: state.book.id, name, bytes })
    await keepOnly(state.book.id)
    return true
  }
  return false
}
