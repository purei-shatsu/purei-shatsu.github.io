// The merge the two devices meet in: remote lines go through the same store and fold as local
// ones, so this is the "a note on each device, both offline" case without a Drive account.
import { putEvents, readLog } from '../src/storage/db'
import { fold, type AppEvent } from '../src/storage/events'
import { shiftDays, todayIso } from '../src/plan/plan'
import type { Note } from '../src/notes/anchor'

const out = document.getElementById('out')!
const lines: string[] = []
const bookId = 'book.pdf:1'

function note(id: string, text: string): Note {
  return { id, page: 7, text, before: '', after: '' } as Note
}

function log(device: string, at: number, bodies: object[]): AppEvent[] {
  return bodies.map((body, index) => ({ ...body, id: `${device}:${index + 1}`, device, seq: index + 1, at: at + index }) as AppEvent)
}

const pc = log('pc', 1000, [
  { type: 'book-opened', bookId, name: 'book.pdf' },
  { type: 'position', bookId, page: 40 },
  { type: 'note', bookId, note: note('pc-1', 'from the PC') },
  { type: 'note', bookId, note: note('shared', 'PC wrote this first') },
])
const phone = log('phone', 2000, [
  { type: 'position', bookId, page: 55 },
  { type: 'note', bookId, note: note('phone-1', 'from the phone') },
  { type: 'note', bookId, note: note('shared', 'phone wrote this later') },
])

function check(what: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  lines.push(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${JSON.stringify(got)}${ok ? '' : ' want ' + JSON.stringify(want)}`)
}

try {
  // The wire format is one event per line, which is what each device uploads as its own log.
  const wire = phone.map((event) => JSON.stringify(event)).join('\n')
  const parsed = wire.split('\n').filter(Boolean).map((line) => JSON.parse(line) as AppEvent)
  check('ndjson round trip', parsed, phone)

  await putEvents(pc)
  await putEvents(parsed)
  await putEvents(parsed)

  const stored = await readLog()
  check('no duplicates after folding the same log twice', stored.length, 7)

  const state = fold(stored)
  const notes = state.notes[bookId]
  check('the PC note survived', notes['pc-1']?.text, 'from the PC')
  check('the phone note survived', notes['phone-1']?.text, 'from the phone')
  check('the same note edited on both keeps the later one', notes['shared']?.text, 'phone wrote this later')
  check('position is the latest write', state.pages[bookId], 55)
  check('the book is the one that was opened', state.book, { id: bookId, name: 'book.pdf' })

  // The day's first page is a stored value: last night only seeds it, and a correction replaces it.
  const day = todayIso()
  const started = fold([
    ...pc,
    ...log('pc', Date.now(), [
      { type: 'session-start', bookId, date: shiftDays(day, -1), page: 11 },
      { type: 'session-start', bookId, date: day, page: 20 },
      { type: 'session-start', bookId, date: day, page: 25 },
    ]),
  ])
  check('the start is the one written for today', started.starts[bookId], 25)
  check('last night is only what seeds it', started.nights[bookId], 40)
  check('a day without a start of its own has none', fold(pc).starts[bookId], undefined)

  // Order of arrival must not change the result: the phone pulling first has to agree with the PC.
  check('the fold is order independent', fold([...phone, ...pc]), fold([...pc, ...phone]))
} catch (err) {
  lines.push(`FAILED ${err instanceof Error ? err.message : String(err)}`)
}

out.textContent = lines.join('\n')
