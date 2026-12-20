import { useSyncExternalStore } from 'react'

const listeners = new Set<() => void>()
let query: MediaQueryList | null = null

/** A resolution query only matches one ratio, so each change needs a fresh one to watch the next. */
function watch() {
  query?.removeEventListener('change', onChange)
  query = matchMedia(`(resolution: ${devicePixelRatio}dppx)`)
  query.addEventListener('change', onChange)
}

function onChange() {
  watch()
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) watch()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      query?.removeEventListener('change', onChange)
      query = null
    }
  }
}

/** A browser zoom moves devicePixelRatio without changing any CSS size, and nothing reports it. */
export function useDevicePixelRatio() {
  return useSyncExternalStore(subscribe, () => devicePixelRatio)
}
