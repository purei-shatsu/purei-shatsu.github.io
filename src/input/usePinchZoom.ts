import { useEffect, useRef, type RefObject } from 'react'

type Handlers = {
  start: () => void
  move: (factor: number) => void
  end: () => void
}

/** Reports the live spread of a two-finger gesture as a factor of its starting distance. */
export function usePinchZoom(
  target: RefObject<HTMLElement | null>,
  enabled: boolean,
  handlers: Handlers
) {
  const latest = useRef(handlers)
  latest.current = handlers

  useEffect(() => {
    const element = target.current
    if (!element || !enabled) return
    let startDistance = 0

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 2) return
      startDistance = distance(event.touches)
      latest.current.start()
    }

    const onMove = (event: TouchEvent) => {
      if (event.touches.length !== 2 || startDistance === 0) return
      // Without this the browser zooms the whole page instead.
      event.preventDefault()
      latest.current.move(distance(event.touches) / startDistance)
    }

    const onEnd = () => {
      if (startDistance === 0) return
      startDistance = 0
      latest.current.end()
    }

    element.addEventListener('touchstart', onStart, { passive: true })
    element.addEventListener('touchmove', onMove, { passive: false })
    element.addEventListener('touchend', onEnd)
    element.addEventListener('touchcancel', onEnd)
    return () => {
      element.removeEventListener('touchstart', onStart)
      element.removeEventListener('touchmove', onMove)
      element.removeEventListener('touchend', onEnd)
      element.removeEventListener('touchcancel', onEnd)
    }
  }, [target, enabled])
}

function distance(touches: TouchList) {
  return Math.hypot(
    touches[0].clientX - touches[1].clientX,
    touches[0].clientY - touches[1].clientY
  )
}
