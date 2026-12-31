const LETTER = /[\p{L}\p{M}\p{N}]/u

export type Word = { word: string; start: number; end: number }

/**
 * The word sitting on `offset` of a page's joined text, or null when the offset is not on one.
 * pdf.js joins its spans with a space, so a word hyphenated across a line break arrives as
 * "encon- trar" and is stitched back here rather than looked up in halves.
 */
export function wordAround(text: string, offset: number): Word | null {
  if (!LETTER.test(text[offset] ?? '')) return null
  let start = offset
  while (start > 0 && links(text, start - 1)) start--
  let end = offset + 1
  while (end < text.length && links(text, end)) end++
  return { word: text.slice(start, end).replace(/- /g, ''), start, end }
}

function links(text: string, index: number) {
  const char = text[index]
  if (LETTER.test(char)) return true
  const before = text[index - 1] ?? ''
  const after = text[index + 1] ?? ''
  // A hyphen holds a word together only between letters, which keeps "guarda-chuva" whole and
  // leaves a dash standing between two words alone.
  if (char === '-') return LETTER.test(before) && (LETTER.test(after) || (after === ' ' && LETTER.test(text[index + 2] ?? '')))
  if (char === ' ') return before === '-' && LETTER.test(text[index - 2] ?? '') && LETTER.test(after)
  return false
}
