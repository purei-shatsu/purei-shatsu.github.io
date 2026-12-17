import { useEffect, useRef, useState } from 'react'
import { PickPdf } from './PickPdf'

type Props = {
  title: string
  page: number
  pageCount: number
  stop: number | null
  onJump: (page: number) => void
  onFile: (file: File) => void
  onPlan?: () => void
  onNotes?: () => void
  linked: boolean
  failed: string | null
  onConnect: () => void
  onRetry: () => void
}

export function TopBar({ title, page, pageCount, stop, onJump, onFile, onPlan, onNotes, linked, failed, onConnect, onRetry }: Props) {
  const [typing, setTyping] = useState(false)
  const [value, setValue] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (typing) input.current?.select()
  }, [typing])

  const submit = () => {
    const wanted = Number(value)
    setTyping(false)
    if (wanted >= 1 && wanted <= pageCount) onJump(Math.floor(wanted))
  }

  return (
    <header className="topbar">
      <span className="topbar-title">{title}</span>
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
      {/* A sync that works says nothing: the only state worth his attention is the one that stopped. */}
      {failed && (
        <button className="topbar-warn" onClick={linked ? onRetry : onConnect} title={failed}>
          Sync failed
        </button>
      )}
      {stop !== null && (
        <span className={page > stop ? 'topbar-stop is-past' : 'topbar-stop'} title="Where today's reading ends">
          {'→ ' + stop}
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
