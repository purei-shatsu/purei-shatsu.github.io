import { useCallback, useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { loadPdf } from './pdf/loadPdf'
import { Opener } from './components/Opener'
import { Reader } from './components/Reader'
import { TopBar } from './components/TopBar'

type Book = { name: string; doc: PDFDocumentProxy }

export function App() {
  const [book, setBook] = useState<Book | null>(null)
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const jump = useRef<((page: number) => void) | null>(null)

  const openFile = useCallback(async (file: File) => {
    setOpening(true)
    setError(null)
    try {
      const doc = await loadPdf(file)
      setBook({ name: file.name, doc })
      setPage(1)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setOpening(false)
    }
  }, [])

  // The browser opens a dropped PDF in place of the app unless both events are cancelled.
  useEffect(() => {
    const swallow = (event: DragEvent) => event.preventDefault()
    window.addEventListener('dragover', swallow)
    window.addEventListener('drop', swallow)
    return () => {
      window.removeEventListener('dragover', swallow)
      window.removeEventListener('drop', swallow)
    }
  }, [])

  return (
    <div className="app">
      <TopBar
        title={book ? book.name : 'Book Reader'}
        page={page}
        pageCount={book?.doc.numPages ?? 0}
        onJump={(wanted) => jump.current?.(wanted)}
      />
      {book ? (
        <Reader doc={book.doc} onPageChange={setPage} jump={jump} />
      ) : (
        <Opener onFile={openFile} opening={opening} error={error} />
      )}
    </div>
  )
}
