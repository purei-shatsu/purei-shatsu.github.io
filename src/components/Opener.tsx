import { useState } from 'react'
import { PickPdf } from './PickPdf'
import type { Stage } from '../sync/sync'

type Props = { onFile: (file: File) => void; opening: boolean; error: string | null; linked: boolean; stage: Stage | null }

export function Opener({ onFile, opening, error, linked, stage }: Props) {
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
      {linked && stage && <p className="opener-status">{wording(stage)}</p>}
      {stage?.kind === 'downloading' && stage.total !== null && (
        <div className="opener-bar">
          <span style={{ width: `${Math.round((stage.got / stage.total) * 100)}%` }} />
        </div>
      )}
      {error && <p className="opener-error">{error}</p>}
    </div>
  )
}

function wording(stage: Stage) {
  if (stage.kind === 'checking') return 'Checking Drive…'
  if (stage.kind === 'done') return 'Nothing in Drive yet'
  const got = megabytes(stage.got)
  return `Downloading ${stage.name}, ${stage.total === null ? got : `${got} of ${megabytes(stage.total)}`}`
}

function megabytes(bytes: number) {
  return (bytes / 1024 / 1024).toFixed(1) + ' MB'
}
