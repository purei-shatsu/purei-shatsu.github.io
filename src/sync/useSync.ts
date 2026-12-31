import { useCallback, useEffect, useRef, useState } from 'react'
import { connect, connected, warm } from './auth'
import { sync, type Stage } from './sync'

const EVERY = 60_000
const SETTLE = 3_000

export function useSync(onRemote: () => void) {
  const [linked, setLinked] = useState(connected)
  const [failed, setFailed] = useState<string | null>(null)
  const [stage, setStage] = useState<Stage | null>(null)
  const running = useRef(false)
  const soon = useRef<number | undefined>(undefined)
  const remote = useRef(onRemote)
  remote.current = onRemote

  const run = useCallback(async () => {
    if (running.current || !connected() || !navigator.onLine) return
    running.current = true
    try {
      if (await sync(setStage)) remote.current()
      setFailed(null)
    } catch (err) {
      console.error('Drive sync', err)
      setFailed(err instanceof Error ? err.message : String(err))
      setStage(null)
    } finally {
      running.current = false
    }
  }, [])

  // Reading writes a position event per page, so a push per event would be a push per page turn.
  const nudge = useCallback(() => {
    clearTimeout(soon.current)
    soon.current = window.setTimeout(run, SETTLE)
  }, [run])

  useEffect(() => {
    warm()
    run()
    const wake = () => {
      if (document.visibilityState === 'visible') run()
    }
    const timer = window.setInterval(run, EVERY)
    window.addEventListener('online', run)
    document.addEventListener('visibilitychange', wake)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', run)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [run])

  const link = useCallback(async () => {
    try {
      await connect()
      setLinked(true)
      setFailed(null)
      run()
    } catch (err) {
      console.error('Drive sync', err)
      setFailed(err instanceof Error ? err.message : String(err))
    }
  }, [run])

  return { linked, failed, stage, nudge, retry: run, link }
}
