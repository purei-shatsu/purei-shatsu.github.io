import { useState } from 'react'
import { PickPdf } from './PickPdf'
import type { Stage } from '../sync/sync'

type Props = { onFile: (file: File) => void; opening: boolean; error: string | null; linked: boolean; stage: Stage | null; failed: string | null }

export function Opener({ onFile, opening, error, linked, stage, failed }: Props) {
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
      {failed && <p className="opener-error">Sync failed: {failed}</p>}
    </div>
  )
}

function wording(stage: Stage) {
  if (stage.kind === 'checking') return 'Checking Drive…'
  if (stage.kind === 'done') return finished(stage)
  const got = megabytes(stage.got)
  return `Downloading ${stage.name}, ${stage.total === null ? got : `${got} of ${megabytes(stage.total)}`}`
}

// Which half is missing is the whole question when the book does not arrive, so the line says
// whether Drive had no logs, logs with no book in them, or a book whose PDF is not up yet.
function finished(stage: Extract<Stage, { kind: 'done' }>) {
  if (stage.book === null) {
    if (stage.logs === 0) return 'Nothing in Drive yet'
    return `No book in Drive's ${stage.logs} log${stage.logs === 1 ? '' : 's'} yet`
  }
  if (!stage.file) return `Waiting for ${stage.book} to be uploaded from the PC`
  return `Opening ${stage.book}…`
}

function megabytes(bytes: number) {
  return (bytes / 1024 / 1024).toFixed(1) + ' MB'
}
