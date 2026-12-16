import type { PDFDocumentProxy } from 'pdfjs-dist'
import { extractPageContent, type PageContent } from '../pdf/reflow'

// How far from the average the search wanders looking for a break. Chapters run shorter than
// this, so the stop it settles on is nearly always a real one.
const RADIUS = 15
// A chapter title is set well above body size, and this clears a bold run-in head.
const HEADING_EM = 1.25
// Share of the page left empty under the last line. A page of solid text leaves about a tenth,
// and on the book measured here no chapter ended with less than a quarter free.
const BLANK = 0.25

export type Ending = 'chapter' | 'blank'

const extracted = new WeakMap<PDFDocumentProxy, Map<number, Promise<PageContent | null>>>()
const outlines = new WeakMap<PDFDocumentProxy, Promise<number[]>>()

/** The pages a chapter starts on, taken from the PDF's own bookmarks; empty when it has none. */
export function chapterStarts(doc: PDFDocumentProxy): Promise<number[]> {
  let pages = outlines.get(doc)
  if (!pages) outlines.set(doc, (pages = readOutline(doc)))
  return pages
}

// Resolving a bookmark means asking the file which page its target sits on, one round trip each.
async function readOutline(doc: PDFDocumentProxy): Promise<number[]> {
  const pages: number[] = []
  const walk = async (items: { dest: string | unknown[] | null; items: unknown[] }[]) => {
    for (const item of items) {
      const dest = typeof item.dest === 'string' ? await doc.getDestination(item.dest) : item.dest
      const target = dest?.[0]
      if (typeof target === 'number') pages.push(target + 1)
      else if (target) pages.push((await doc.getPageIndex(target as never)) + 1)
      await walk(item.items as typeof items)
    }
  }
  await walk((await doc.getOutline()) ?? [])
  return [...new Set(pages)].sort((a, b) => a - b)
}

/**
 * The page today's reading should end on: the break nearest the average, which may be before or
 * after it, or the average itself when nothing around it reads like the end of anything.
 */
export async function findStop(
  doc: PDFDocumentProxy,
  target: number,
  lower: number,
  upper: number,
  starts: number[]
): Promise<number> {
  const around = ring(target, lower, upper)
  for (const page of around) {
    if (await closesChapter(doc, page, starts)) return page
  }
  for (const page of around) {
    if (await blank(doc, page)) return page
  }
  return target
}

/** Why a page reads like a place to stop, in the order findStop prefers; null when it doesn't. */
export async function ending(
  doc: PDFDocumentProxy,
  page: number,
  starts: number[]
): Promise<Ending | null> {
  if (await closesChapter(doc, page, starts)) return 'chapter'
  if (await blank(doc, page)) return 'blank'
  return null
}

// The bookmarks are the author's own structure, so where there are any the guesswork sits
// them out: measured on a real book, blank space alone missed a quarter of the chapter ends.
function closesChapter(doc: PDFDocumentProxy, page: number, starts: number[]) {
  if (starts.length > 0) return starts.includes(page + 1)
  return heads(doc, page + 1)
}

// Pages around the average, nearest first, the earlier of two equally far ones first: a stop
// reached sooner beats the same distance further on.
function ring(target: number, lower: number, upper: number) {
  const pages: number[] = []
  for (let away = 0; away <= RADIUS; away++) {
    for (const page of away === 0 ? [target] : [target - away, target + away]) {
      if (page >= lower && page <= upper) pages.push(page)
    }
  }
  return pages
}

async function heads(doc: PDFDocumentProxy, pageNumber: number) {
  if (pageNumber > doc.numPages) return false
  const first = (await contentOf(doc, pageNumber))?.blocks[0]
  return first?.kind === 'text' && first.em >= HEADING_EM
}

async function blank(doc: PDFDocumentProxy, pageNumber: number) {
  const content = await contentOf(doc, pageNumber)
  return content !== null && 1 - content.contentBottom / content.pageHeight >= BLANK
}

// The search walks the same pages twice and the reader lays them out again later, so each
// page is read off the file once per book.
function contentOf(doc: PDFDocumentProxy, pageNumber: number) {
  let cache = extracted.get(doc)
  if (!cache) extracted.set(doc, (cache = new Map()))
  let content = cache.get(pageNumber)
  if (!content) cache.set(pageNumber, (content = extractPageContent(doc, pageNumber)))
  return content
}
