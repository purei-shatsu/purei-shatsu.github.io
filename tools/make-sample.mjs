// Builds a tiny text PDF so the reflow extractor can be checked without a real book.
// node tools/make-sample.mjs [pages]
import { writeFileSync } from 'node:fs'

const count = Number(process.argv[2] ?? 1)

const body = [
  'Pensou-se, durante algum tempo, que todas as obras editadas com os',
  'nomes de Currer, Ellis e Acton Bell fossem, realmente, o produto da pena de',
  'uma so pessoa. Tentei corrigir esse engano mediante algumas palavras de reti-',
  'ficacao, apensas a terceira edicao de Jane Eyre.',
  'Mas, como parece que tampouco elas mereceram credito, aconselham-me',
  'agora que esclareca o caso de uma vez por todas.',
]

function pageLines(pageNumber) {
  const lines = [{ x: 92, y: 760, size: 16, text: `CAPITULO ${pageNumber}` }]
  // Pages of different lengths are what makes a height guess wrong, so vary them.
  const rows = 6 + ((pageNumber * 7) % 24)
  for (let row = 0; row < rows; row++) {
    const text = body[row % body.length]
    lines.push({ x: row % body.length === 0 ? 92 : 72, y: 700 - row * 14, size: 11, text })
  }
  lines.push({ x: 300, y: 60, size: 11, text: String(pageNumber) })
  return lines
}

const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '']
const kids = []
for (let pageNumber = 1; pageNumber <= count; pageNumber++) {
  const stream = pageLines(pageNumber)
    .map(({ x, y, size, text }) => `BT /F1 ${size} Tf 1 0 0 1 ${x} ${y} Tm (${text}) Tj ET`)
    .join('\n')
  const contents = objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
  const page = objects.push(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${
      count * 2 + 3
    } 0 R >> >> /Contents ${contents} 0 R >>`
  )
  kids.push(`${page} 0 R`)
}
objects[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${count} >>`
objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')

let pdf = '%PDF-1.4\n'
objects.forEach((object, index) => {
  pdf += `${index + 1} 0 obj\n${object}\nendobj\n`
})
pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n%%EOF\n`

writeFileSync(new URL('./sample.pdf', import.meta.url), pdf, 'latin1')
console.log(`wrote tools/sample.pdf with ${count} page(s)`)
