import { useEffect, useRef, useState } from 'react'
import type { Note } from '../notes/anchor'

type Props = {
  note: Note
  saved: boolean
  at: { x: number; y: number } | null
  onSave: (body: string) => void
  onDelete: () => void
  onClose: () => void
}

export function NoteBox({ note, saved, at, onSave, onDelete, onClose }: Props) {
  const [body, setBody] = useState(note.body)
  const field = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    field.current?.focus()
    const key = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  return (
    <div className={at ? 'note-box' : 'note-box is-sheet'} style={at ? { left: at.x, top: at.y } : undefined}>
      <q className="note-quote">{note.text}</q>
      <textarea
        ref={field}
        className="note-field"
        value={body}
        rows={4}
        placeholder="Note for the meeting"
        onChange={(event) => setBody(event.target.value)}
      />
      <div className="note-actions">
        {saved && (
          <button className="note-delete" onClick={onDelete}>
            Delete
          </button>
        )}
        <button className="note-cancel" onClick={onClose}>
          Cancel
        </button>
        <button className="note-save" disabled={body.trim().length === 0} onClick={() => onSave(body.trim())}>
          Save
        </button>
      </div>
    </div>
  )
}
