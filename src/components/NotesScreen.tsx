import { useMemo, useState } from 'react'
import type { Note } from '../notes/anchor'

type Props = {
  notes: Note[]
  onOpen: (note: Note) => void
  onClose: () => void
}

export function NotesScreen({ notes, onOpen, onClose }: Props) {
  const [query, setQuery] = useState('')

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return notes
      .filter((note) => needle === '' || `${note.text}\n${note.body}`.toLowerCase().includes(needle))
      .sort((a, b) => a.page - b.page || a.id.localeCompare(b.id))
  }, [notes, query])

  return (
    <div className="screen">
      <div className="screen-top">
        <div className="screen-head">
          <h2 className="screen-title">Notes</h2>
          <button className="screen-close" onClick={onClose}>
            Back to the book
          </button>
        </div>
        <input
          className="notes-search"
          type="search"
          placeholder="Search the notes"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {shown.length === 0 ? (
        <p className="notes-empty">{notes.length === 0 ? 'No notes yet.' : 'Nothing matches.'}</p>
      ) : (
        <div className="notes-list">
          {shown.map((note) => (
            <button key={note.id} className="notes-entry" onClick={() => onOpen(note)}>
              <span className="notes-page">{note.page}</span>
              <span className="notes-quote">{note.text}</span>
              {note.body && <span className="notes-body">{note.body}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
