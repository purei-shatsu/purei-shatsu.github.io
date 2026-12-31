import { chunkOf } from './chunk.js'

export type Sense = { pos: string; gloss: string }
export type Definition = { headword: string; from?: string; senses: Sense[] }

type Entry = { p: string; g: string[] }[]

// A tooltip is read at a glance, and the senses come out of the build already ordered as Wiktionary
// has them, so the first few are the common ones.
const SENSES = 3
const chunks = new Map<string, Promise<Record<string, unknown>>>()

function load(kind: 'dict' | 'lemma', word: string) {
  const name = kind + '/' + chunkOf(word)
  let chunk = chunks.get(name)
  if (!chunk) {
    // A chunk no word in it was ever generated for answers 404, which is a miss, not a failure.
    chunk = fetch(import.meta.env.BASE_URL + name + '.json').then((response) => (response.ok ? response.json() : {}))
    chunks.set(name, chunk)
  }
  return chunk
}

/**
 * The dictionary entry for a word as it appears on the page, or null when there is none.
 * Portuguese inflects far past what a headword list holds, so a form with no entry of its own is
 * taken through the lemma table: "encontrássemos" is only ever found under "encontrar".
 */
export async function define(word: string): Promise<Definition | null> {
  const surface = word.normalize('NFC').toLowerCase()
  const hyphen = surface.indexOf('-')
  // An enclitic pronoun is not in the lemma table either: "encontrá-lo" is looked up as "encontrá".
  const forms = hyphen > 0 ? [surface, surface.slice(0, hyphen)] : [surface]

  const tried = new Set<string>()
  for (const form of forms) {
    const lemma = (await load('lemma', form))[form]
    for (const candidate of [form, typeof lemma === 'string' ? lemma : form]) {
      if (tried.has(candidate)) continue
      tried.add(candidate)
      const entry = (await load('dict', candidate))[candidate] as Entry | undefined
      if (!entry) continue
      const senses = entry.flatMap((part) => part.g.map((gloss) => ({ pos: part.p, gloss }))).slice(0, SENSES)
      return { headword: candidate, from: candidate === surface ? undefined : surface, senses }
    }
  }
  return null
}
