// Builds the offline Portuguese dictionary the PC reader hovers against: node tools/build-dict.mjs
// Writes public/dict (senses) and public/lemma (inflected form -> headword), one file per two-letter
// chunk. The two downloads are kept in tools/dict-cache so a rerun costs nothing.
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { createGunzip } from 'node:zlib'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chunkOf } from '../src/dict/chunk.js'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const cache = path.join(root, 'tools', 'dict-cache')

const WIKTIONARY = 'https://kaikki.org/dictionary/downloads/pt/pt-extract.jsonl.gz'
const LEMMAS = 'https://raw.githubusercontent.com/michmech/lemmatization-lists/master/lemmatization-pt.txt'
// A tooltip is read at a glance, and the long tail of an entry's senses is mostly archaic or regional.
const SENSES = 3

async function fetched(url, name) {
  const file = path.join(cache, name)
  if (existsSync(file)) return file
  console.log('Downloading ' + name + '...')
  const response = await fetch(url)
  if (!response.ok) throw new Error(url + ' answered ' + response.status)
  // Written aside and moved, so a download cut off halfway is not cached as the real thing.
  const partial = file + '.part'
  await pipeline(Readable.fromWeb(response.body), createWriteStream(partial))
  renameSync(partial, file)
  return file
}

// Wiktionary carries an entry per inflected form as well, whose only sense points at the headword
// ("plural de casa"). Those are no use in a tooltip, so they are turned into lemmas instead: a word
// keeps its own entry only when it has senses of its own, which is what keeps the noun "livro" from
// being read as a form of "livrar".
async function senses(file) {
  const words = new Map()
  const forms = new Map()
  const lines = createInterface({
    input: createReadStream(file).pipe(createGunzip()),
    crlfDelay: Infinity,
  })
  for await (const line of lines) {
    if (!line) continue
    let entry
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    if (entry.lang_code !== 'pt' || !entry.word || !entry.senses) continue
    const word = entry.word.normalize('NFC')
    const glosses = []
    for (const sense of entry.senses) {
      const lemma = sense.tags?.includes('form-of') ? sense.form_of?.[0]?.word : null
      if (lemma) {
        const key = word.toLowerCase()
        const value = lemma.normalize('NFC').toLowerCase()
        if (key !== value && !forms.has(key)) forms.set(key, value)
        continue
      }
      for (const gloss of sense.glosses ?? []) if (glosses.length < SENSES) glosses.push(gloss)
    }
    if (!glosses.length) continue
    const found = words.get(word)
    if (found) found.push({ p: entry.pos, g: glosses })
    else words.set(word, [{ p: entry.pos, g: glosses }])
  }
  return { words, forms }
}

function lemmas(file) {
  const pairs = new Map()
  // The file opens on a byte order mark, which would otherwise ride along in the first lemma.
  for (const line of readFileSync(file, 'utf8').replace(/^﻿/, '').split('\n')) {
    const [lemma, form] = line.split('\t')
    if (!lemma || !form) continue
    const key = form.trim().toLowerCase().normalize('NFC')
    const value = lemma.trim().toLowerCase().normalize('NFC')
    if (key && value && key !== value && !pairs.has(key)) pairs.set(key, value)
  }
  return pairs
}

function write(name, entries) {
  const dir = path.join(root, 'public', name)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const chunks = new Map()
  for (const [word, value] of entries) {
    const key = chunkOf(word)
    const chunk = chunks.get(key) ?? {}
    chunk[word] = value
    chunks.set(key, chunk)
  }
  let bytes = 0
  for (const [key, chunk] of chunks) {
    const json = JSON.stringify(chunk)
    writeFileSync(path.join(dir, key + '.json'), json)
    bytes += Buffer.byteLength(json)
  }
  console.log(`${name}: ${entries.size} words in ${chunks.size} files, ${(bytes / 1e6).toFixed(1)} MB`)
}

mkdirSync(cache, { recursive: true })
const [extract, list] = await Promise.all([
  fetched(WIKTIONARY, 'pt-extract.jsonl.gz'),
  fetched(LEMMAS, 'lemmatization-pt.txt'),
])
const { words, forms } = await senses(extract)
write('dict', words)
const table = lemmas(list)
for (const [form, lemma] of forms) if (!table.has(form)) table.set(form, lemma)
write('lemma', table)
