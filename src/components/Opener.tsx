import { useRef, useState } from 'react'

type Props = { onFile: (file: File) => void; opening: boolean; error: string | null }

export function Opener({ onFile, opening, error }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const take = (file: File | undefined) => {
    if (file) onFile(file)
  }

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
        take(event.dataTransfer.files[0])
      }}
    >
      <p className="opener-hint">Drop a PDF here</p>
      <button className="opener-button" onClick={() => input.current?.click()} disabled={opening}>
        {opening ? 'Opening…' : 'Choose a PDF'}
      </button>
      {error && <p className="opener-error">{error}</p>}
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(event) => {
          take(event.target.files?.[0])
          event.target.value = ''
        }}
      />
    </div>
  )
}
