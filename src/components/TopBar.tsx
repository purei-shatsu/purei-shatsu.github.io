import { useEffect, useRef, useState } from 'react'
import { PickPdf } from './PickPdf'

type Props = {
  title: string
  page: number
  pageCount: number
  stop: number | null
  start: number
  onStart: (page: number) => void
  onJump: (page: number) => void
  onFile: (file: File) => void
  onPlan?: () => void
  onNotes?: () => void
  linked: boolean
  failed: string | null
  onConnect: () => void
  onRetry: () => void
}

export function TopBar({ title, page, pageCount, stop, start, onStart, onJump, onFile, onPlan, onNotes, linked, failed, onConnect, onRetry }: Props) {
  const [typing, setTyping] = useState(false)
  const [value, setValue] = useState('')
  const [editing, setEditing] = useState(false)
  const [startValue, setStartValue] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const startInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (typing) input.current?.select()
  }, [typing])

  useEffect(() => {
    if (editing) startInput.current?.select()
  }, [editing])

  const submit = () => {
    const wanted = Number(value)
    setTyping(false)
    if (wanted >= 1 && wanted <= pageCount) onJump(Math.floor(wanted))
  }

  const submitStart = () => {
    const wanted = Number(startValue)
    setEditing(false)
    if (wanted >= 1 && wanted <= pageCount) onStart(Math.floor(wanted))
  }

  return (
    <header className="topbar">
      <span className="topbar-title">{title}</span>
      <div className="topbar-actions">
        {onPlan && (
          <button className="topbar-swap" onClick={onPlan}>
            Plan
          </button>
        )}
        {onNotes && (
          <button className="topbar-swap" onClick={onNotes}>
            Notes
          </button>
        )}
        {pageCount > 0 && (
          <PickPdf className="topbar-swap" onFile={onFile}>
            Open another
          </PickPdf>
        )}
        {!linked && (
          <button className="topbar-swap" onClick={onConnect}>
            Drive
          </button>
        )}
      </div>
      {/* A sync that works says nothing: the only state worth his attention is the one that stopped. */}
      {failed && (
        <button className="topbar-warn" onClick={linked ? onRetry : onConnect} title={failed}>
          Sync failed: {failed}
        </button>
      )}
      {stop !== null && (
        <span className={page > stop ? 'topbar-stop is-past' : 'topbar-stop'} title="Where today's reading runs from and ends">
          {editing ? (
            <input
              ref={startInput}
              className="topbar-input topbar-start"
              type="number"
              inputMode="numeric"
              value={startValue}
              onChange={(event) => setStartValue(event.target.value)}
              onBlur={submitStart}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitStart()
                if (event.key === 'Escape') setEditing(false)
              }}
            />
          ) : (
            <button
              className="topbar-start topbar-jump"
              onClick={() => {
                setStartValue(String(start))
                setEditing(true)
              }}
            >
              {start}
            </button>
          )}
          {' → ' + stop}
        </span>
      )}
      {pageCount > 0 &&
        (typing ? (
          <span className="topbar-page">
            <input
              ref={input}
              className="topbar-input"
              type="number"
              inputMode="numeric"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onBlur={submit}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submit()
                if (event.key === 'Escape') setTyping(false)
              }}
            />
            {` / ${pageCount}`}
          </span>
        ) : (
          <button
            className="topbar-page topbar-jump"
            onClick={() => {
              setValue(String(page))
              setTyping(true)
            }}
          >
            {page} / {pageCount}
          </button>
        ))}
    </header>
  )
}
