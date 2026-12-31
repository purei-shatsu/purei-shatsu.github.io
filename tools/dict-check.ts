// Checks what a hover resolves to, from the offset under the pointer to the senses shown:
// node tools/dump.js /tools/dict-check.html. The lookups run against the real public/dict files.
import { wordAround } from '../src/dict/word'
import { define } from '../src/dict/lookup'

const out = document.getElementById('out')!
const lines: string[] = []
let failed = 0

function is(what: string, got: string, want: string) {
  if (got !== want) failed++
  lines.push(`${got === want ? 'ok  ' : 'FAIL'} ${what}: ${got}${got === want ? '' : ` (wanted ${want})`}`)
}

// A page's joined text, as collect() in Page.tsx builds it: one space between pdf.js spans.
const page = 'o livro de guarda-chuva encon- trar casas, encontrá-lo 1980 ação'

const cases: [string, number, string][] = [
  ['plain word', page.indexOf('livro') + 2, 'livro'],
  ['compound', page.indexOf('guarda-chuva') + 8, 'guarda-chuva'],
  ['hyphenated across spans', page.indexOf('encon- trar') + 2, 'encontrar'],
  ['second half of the same break', page.indexOf('encon- trar') + 8, 'encontrar'],
  ['enclitic', page.indexOf('encontrá-lo') + 3, 'encontrá-lo'],
  ['accented', page.indexOf('ação') + 1, 'ação'],
  ['before a comma', page.indexOf('casas') + 4, 'casas'],
  ['digits', page.indexOf('1980') + 1, '1980'],
]
for (const [what, offset, want] of cases) is(what, wordAround(page, offset)?.word ?? '(none)', want)
is('on a comma', wordAround(page, page.indexOf('casas,') + 5)?.word ?? '(none)', '(none)')
is('on a space', wordAround(page, page.indexOf(' livro'))?.word ?? '(none)', '(none)')

try {
  const looked: [string, string][] = [
    ['livro', 'livro'],
    ['encontrássemos', 'encontrar'],
    ['Casas', 'casa'],
    ['encontrá-lo', 'encontrar'],
    ['guarda-chuva', 'guarda-chuva'],
    ['zzqxw', '(none)'],
  ]
  for (const [word, want] of looked) {
    const found = await define(word)
    is('define ' + word, found?.headword ?? '(none)', want)
    if (found) lines.push(`     ${found.senses.map((sense) => `[${sense.pos}] ${sense.gloss}`).join(' | ').slice(0, 160)}`)
  }
} catch (err) {
  failed++
  lines.push(`FAILED ${err instanceof Error ? err.message : String(err)}`)
}

lines.push(failed ? `FAIL ${failed} case(s)` : 'all cases pass')
out.textContent = lines.join('\n')
