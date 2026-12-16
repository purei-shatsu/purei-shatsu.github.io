import { OPS, Util, type PDFDocumentProxy } from 'pdfjs-dist'

export type Rect = { x: number; y: number; width: number; height: number }

export type Block =
  | { kind: 'text'; top: number; text: string; em: number; center: boolean }
  | { kind: 'figure'; top: number; rect: Rect }

export type PageContent = {
  pageWidth: number
  pageHeight: number
  bodySize: number
  contentBottom: number
  blocks: Block[]
}

type Line = { y: number; left: number; right: number; size: number; text: string }

// A page carrying less text than this is a scan or a plate: it reads better as the original image.
const MIN_CHARS = 20

/** Lays a page out as paragraphs in page coordinates, or null when it has no text to reflow. */
export async function extractPageContent(
  doc: PDFDocumentProxy,
  pageNumber: number
): Promise<PageContent | null> {
  const page = await doc.getPage(pageNumber)
  const viewport = page.getViewport({ scale: 1 })
  const content = await page.getTextContent()

  const lines = groupLines(content.items as TextItemLike[], viewport.transform)
  if (lines.reduce((total, line) => total + line.text.length, 0) < MIN_CHARS) return null

  dropFolios(lines)
  const bodySize = medianSize(lines)
  const left = Math.min(...lines.map((line) => line.left))
  const right = Math.max(...lines.map((line) => line.right))
  const gap = medianGap(lines)

  const figures = await findFigures(page, viewport.transform, viewport.width * viewport.height)
  const blocks: Block[] = paragraphs(lines, { left, right, bodySize, gap, pageWidth: viewport.width })
  for (const rect of figures) blocks.push({ kind: 'figure', top: rect.y, rect })
  blocks.sort((a, b) => a.top - b.top)

  const contentBottom = Math.max(
    ...lines.map((line) => line.y),
    ...figures.map((rect) => rect.y + rect.height)
  )

  return { pageWidth: viewport.width, pageHeight: viewport.height, bodySize, contentBottom, blocks }
}

type TextItemLike = { str: string; width: number; transform: number[] }

function groupLines(items: TextItemLike[], base: number[]): Line[] {
  const placed: { y: number; size: number; parts: { x: number; width: number; str: string }[] }[] = []

  for (const item of items) {
    if (!item.str) continue
    const t = Util.transform(base, item.transform)
    const size = Math.hypot(t[2], t[3])
    const x = t[4]
    const y = t[5]
    const row = placed.find((line) => Math.abs(line.y - y) <= Math.max(line.size, size) * 0.4)
    if (row) row.parts.push({ x, width: item.width, str: item.str })
    else placed.push({ y, size, parts: [{ x, width: item.width, str: item.str }] })
  }

  return placed
    .sort((a, b) => a.y - b.y)
    .map(({ y, size, parts }) => {
      parts.sort((a, b) => a.x - b.x)
      let text = ''
      let cursor = parts[0].x
      for (const part of parts) {
        if (text && part.x - cursor > size * 0.2 && !/\s$/.test(text) && !/^\s/.test(part.str)) text += ' '
        text += part.str
        cursor = part.x + part.width
      }
      return { y, size, left: parts[0].x, right: cursor, text: text.replace(/\s+/g, ' ').trim() }
    })
    .filter((line) => line.text.length > 0)
}

function dropFolios(lines: Line[]) {
  const isFolio = (line: Line | undefined) => line !== undefined && /^[0-9ivxlc]{1,6}$/i.test(line.text)
  if (isFolio(lines[lines.length - 1])) lines.pop()
  if (isFolio(lines[0])) lines.shift()
}

function medianSize(lines: Line[]) {
  const sizes: number[] = []
  for (const line of lines) for (let i = 0; i < line.text.length; i++) sizes.push(line.size)
  return median(sizes) || 12
}

function medianGap(lines: Line[]) {
  const gaps: number[] = []
  for (let i = 1; i < lines.length; i++) {
    const gap = lines[i].y - lines[i - 1].y
    if (gap > 0) gaps.push(gap)
  }
  return median(gaps) || 14
}

function median(values: number[]) {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

type Metrics = { left: number; right: number; bodySize: number; gap: number; pageWidth: number }

function paragraphs(lines: Line[], metrics: Metrics): Block[] {
  const { left, right, bodySize, gap, pageWidth } = metrics
  const blocks: Block[] = []
  let group: Line[] = []

  const flush = () => {
    if (group.length === 0) return
    const size = median(group.map((line) => line.size)) || bodySize
    blocks.push({
      kind: 'text',
      top: group[0].y,
      text: joinLines(group),
      em: size / bodySize,
      center: group.every((line) => isCentered(line, pageWidth, bodySize)),
    })
    group = []
  }

  for (const line of lines) {
    const previous = group[group.length - 1]
    if (previous) {
      const breaks =
        line.y - previous.y > gap * 1.5 ||
        line.left > left + bodySize * 0.6 ||
        previous.right < right - bodySize * 2.5 ||
        Math.abs(line.size - previous.size) > previous.size * 0.15
      if (breaks) flush()
    }
    group.push(line)
  }
  flush()
  return blocks
}

function joinLines(lines: Line[]) {
  let text = lines[0].text
  for (let i = 1; i < lines.length; i++) {
    const next = lines[i].text
    // A hyphen before a lowercase continuation was put there by the typesetter, not by the word.
    if (/[-‐]$/.test(text) && /^[a-zàáâãéêíóôõúüç]/.test(next)) text = text.slice(0, -1) + next
    else text += ' ' + next
  }
  return text
}

function isCentered(line: Line, pageWidth: number, bodySize: number) {
  const leftGap = line.left
  const rightGap = pageWidth - line.right
  return leftGap > bodySize * 2 && Math.abs(leftGap - rightGap) < bodySize * 1.5
}

type PageWithOps = { getOperatorList: () => Promise<{ fnArray: number[]; argsArray: unknown[] }> }

async function findFigures(page: PageWithOps, base: number[], pageArea: number): Promise<Rect[]> {
  const list = await page.getOperatorList()
  const stack: number[][] = []
  const found: Rect[] = []
  let ctm = [1, 0, 0, 1, 0, 0]

  for (let i = 0; i < list.fnArray.length; i++) {
    const fn = list.fnArray[i]
    if (fn === OPS.save) stack.push(ctm)
    else if (fn === OPS.restore) ctm = stack.pop() ?? ctm
    else if (fn === OPS.transform) ctm = Util.transform(ctm, list.argsArray[i] as number[])
    else if (
      fn === OPS.paintImageXObject ||
      fn === OPS.paintInlineImageXObject ||
      fn === OPS.paintImageMaskXObject
    ) {
      found.push(unitSquareBounds(Util.transform(base, ctm)))
    }
  }

  const sized = found.filter(
    (rect) =>
      rect.width > 32 &&
      rect.height > 32 &&
      // A near page-sized image on a page that also has text is a background or a watermark.
      rect.width * rect.height < pageArea * 0.6
  )
  return merge(sized)
}

function unitSquareBounds(m: number[]): Rect {
  // The image fills the unit square of whatever transform was in force when it was painted.
  const corners = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]
  for (const corner of corners) Util.applyTransform(corner, m)
  const xs = corners.map((point) => point[0])
  const ys = corners.map((point) => point[1])
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

// An illustration is often painted as a row of tiles; each tile alone is not a figure.
function merge(rects: Rect[]): Rect[] {
  const out: Rect[] = []
  for (const rect of rects.sort((a, b) => a.y - b.y)) {
    const near = out.find((other) => overlaps(other, rect, 8))
    if (near) {
      const x = Math.min(near.x, rect.x)
      const y = Math.min(near.y, rect.y)
      near.width = Math.max(near.x + near.width, rect.x + rect.width) - x
      near.height = Math.max(near.y + near.height, rect.y + rect.height) - y
      near.x = x
      near.y = y
    } else out.push({ ...rect })
  }
  return out
}

function overlaps(a: Rect, b: Rect, slack: number) {
  return (
    a.x < b.x + b.width + slack &&
    b.x < a.x + a.width + slack &&
    a.y < b.y + b.height + slack &&
    b.y < a.y + a.height + slack
  )
}

/** The page as one string, with where each block's text starts in it; a figure has no place in it. */
export function textOf(content: PageContent) {
  const offsets: number[] = []
  let text = ''
  for (const block of content.blocks) {
    if (block.kind !== 'text') {
      offsets.push(-1)
      continue
    }
    if (text) text += '\n'
    offsets.push(text.length)
    text += block.text
  }
  return { text, offsets }
}
