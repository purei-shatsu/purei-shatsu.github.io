import { useEffect } from 'react'

// Android drops the sentinel whenever the screen goes off or the app leaves the foreground, so
// coming back has to ask for it again rather than assume the one taken on open is still held.
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let sentinel: WakeLockSentinel | null = null
    let done = false

    const take = () =>
      navigator.wakeLock.request('screen').then(
        (taken) => {
          if (done) taken.release()
          else sentinel = taken
        },
        // Refused while hidden or on a low battery, which is the system's call to make.
        () => {}
      )

    const again = () => {
      if (document.visibilityState === 'visible' && !done) take()
    }

    take()
    document.addEventListener('visibilitychange', again)
    return () => {
      done = true
      document.removeEventListener('visibilitychange', again)
      sentinel?.release()
    }
  }, [active])
}
