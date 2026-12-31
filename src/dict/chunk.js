// Plain JS so the generator in tools/ and the reader share one rule: a word's file is derived
// from the word itself, which is what lets a lookup fetch without an index of its own.

/**
 * @param {string} word
 * @returns {string}
 */
export function chunkOf(word) {
  const letters = word
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z]/g, '_')
  return (letters.slice(0, 2) + '__').slice(0, 2)
}
