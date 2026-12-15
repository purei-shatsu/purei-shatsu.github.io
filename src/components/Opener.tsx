import { useState } from 'react'
import { PickPdf } from './PickPdf'

type Props = { onFile: (file: File) => void; opening: boolean; error: string | null }

export function Opener({ onFile, opening, error }: Props) {
  const [dragging, setDragging] = useState(false)

  return (
    <div
      className={dragging ? 'opener dragging' : 'opener'}
      onDragOver={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        const file = event.dataTransfer.files[0]
        if (file) onFile(file)
      }}
    >
      <p className="opener-hint">Drop a PDF here</p>
      <PickPdf className="opener-button" onFile={onFile} disabled={opening}>
        {opening ? 'Opening…' : 'Choose a PDF'}
      </PickPdf>
      {error && <p className="opener-error">{error}</p>}
    </div>
  )
}
