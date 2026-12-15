// Builds a tiny text PDF so the reflow extractor can be checked without a real book.
import { writeFileSync } from 'node:fs'

const lines = [
  { x: 92, y: 760, size: 16, text: 'O MORRO DOS VENTOS UIVANTES' },
  { x: 92, y: 700, size: 11, text: 'Pensou-se, durante algum tempo, que todas as obras editadas com os' },
  { x: 72, y: 686, size: 11, text: 'nomes de Currer, Ellis e Acton Bell fossem, realmente, o produto da pena de' },
  { x: 72, y: 672, size: 11, text: 'uma so pessoa. Tentei corrigir esse engano mediante algumas palavras de reti-' },
  { x: 72, y: 658, size: 11, text: 'ficacao, apensas a terceira edicao de Jane Eyre.' },
  { x: 92, y: 630, size: 11, text: 'Mas, como parece que tampouco elas mereceram credito, aconselham-me' },
  { x: 72, y: 616, size: 11, text: 'agora que esclareca o caso de uma vez por todas.' },
  { x: 300, y: 60, size: 11, text: '7' },
]

const stream = lines
  .map(({ x, y, size, text }) => `BT /F1 ${size} Tf 1 0 0 1 ${x} ${y} Tm (${text}) Tj ET`)
  .join('\n')

const objects = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
  `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
]

let pdf = '%PDF-1.4\n'
objects.forEach((body, index) => {
  pdf += `${index + 1} 0 obj\n${body}\nendobj\n`
})
pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n%%EOF\n`

writeFileSync(new URL('./sample.pdf', import.meta.url), pdf, 'latin1')
console.log('wrote tools/sample.pdf')
