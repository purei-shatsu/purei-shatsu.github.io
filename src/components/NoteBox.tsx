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
  const [lift, setLift] = useState(0)
  const field = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    field.current?.focus()
    const key = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  // The address bar and the keyboard both sit below the layout viewport the sheet is fixed to,
  // and either one would take its buttons off the screen with it.
  useEffect(() => {
    if (at) return
    const view = visualViewport!
    const follow = () => setLift(Math.max(0, innerHeight - view.height - view.offsetTop))
    follow()
    view.addEventListener('resize', follow)
    view.addEventListener('scroll', follow)
    return () => {
      view.removeEventListener('resize', follow)
      view.removeEventListener('scroll', follow)
    }
  }, [at])

  return (
    <div className={at ? 'note-box' : 'note-box is-sheet'} style={at ? { left: at.x, top: at.y } : { bottom: lift }}>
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
