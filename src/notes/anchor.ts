export type Anchor = { page: number; text: string; before: string; after: string }

export type Note = Anchor & { id: string; body: string }

export type Span = { start: number; end: number }

// How much of the words around the selection is kept to tell two copies of the same phrase apart.
const CONTEXT = 48

export function makeAnchor(page: number, text: string, span: Span): Anchor {
  return {
    page,
    text: text.slice(span.start, span.end),
    before: text.slice(Math.max(0, span.start - CONTEXT), span.start),
    after: text.slice(span.end, span.end + CONTEXT),
  }
}

/**
 * Where an anchor's words sit in this reading of its page, or null when they are not on it.
 * The phone lays the page out from its own text and the PC from pdf.js's spans, so the match is on
 * letters and digits alone: spacing, case and a hyphen left in by the typesetter are all the same words.
 */
export function findRange(text: string, anchor: Anchor): Span | null {
  const hay = fold(text)
  const needle = fold(anchor.text).folded
  if (needle.length === 0) return null
  const before = fold(anchor.before).folded
  const after = fold(anchor.after).folded

  let best: Span | null = null
  let bestScore = -1
  for (let at = hay.folded.indexOf(needle); at !== -1; at = hay.folded.indexOf(needle, at + 1)) {
    const tail = at + needle.length
    const score =
      sharedEnd(hay.folded.slice(Math.max(0, at - before.length), at), before) +
      sharedStart(hay.folded.slice(tail, tail + after.length), after)
    if (score > bestScore) {
      bestScore = score
      best = { start: hay.map[at], end: hay.map[tail - 1] + 1 }
    }
  }
  return best
}

/** The sentence around an offset, ending on a full stop rather than on a comma. */
export function sentenceAt(text: string, offset: number): Span {
  let start = Math.max(0, Math.min(offset, text.length - 1))
  while (start > 0 && !closes(text, start - 1)) start--
  while (start < text.length && /\s/.test(text[start])) start++
  let end = Math.max(start, Math.min(offset, text.length))
  while (end < text.length && !closes(text, end)) end++
  while (end < text.length && closes(text, end)) end++
  return { start, end }
}

// A stop inside a number or an abbreviation is not the end of anything, so only one with space
// after it counts.
function closes(text: string, at: number) {
  if (!'.!?…'.includes(text[at])) return false
  const next = text[at + 1]
  return next === undefined || /[\s"'”’)\]]/.test(next)
}

function fold(text: string) {
  const letters: string[] = []
  const map: number[] = []
  for (let i = 0; i < text.length; i++) {
    if (!/[\p{L}\p{N}]/u.test(text[i])) continue
    for (const letter of text[i].toLowerCase()) {
      letters.push(letter)
      map.push(i)
    }
  }
  return { folded: letters.join(''), map }
}

function sharedStart(a: string, b: string) {
  let shared = 0
  while (shared < a.length && shared < b.length && a[shared] === b[shared]) shared++
  return shared
}

function sharedEnd(a: string, b: string) {
  let shared = 0
  while (shared < a.length && shared < b.length && a[a.length - 1 - shared] === b[b.length - 1 - shared]) shared++
  return shared
}
