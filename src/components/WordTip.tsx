import { useLayoutEffect, useRef, useState } from 'react'
import type { Definition } from '../dict/lookup'
import { fit } from './fit'

type Props = {
  definition: Definition
  at: { x: number; y: number }
}

// Clear of the cursor, so the pointer it was asked from is not sitting on top of the first line.
const OFFSET = 16

export function WordTip({ definition, at }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    setPlace(fit(box.current!, at.x + OFFSET, at.y + OFFSET))
  }, [at, definition])

  return (
    <div className="word-tip" ref={box} style={{ ...place, visibility: place ? 'visible' : 'hidden' }}>
      <span className="word-tip-head">
        {definition.headword}
        {definition.from && <em> ({definition.from})</em>}
      </span>
      {definition.senses.map((sense, index) => (
        <span key={index}>
          <em>{sense.pos}</em> {sense.gloss}
        </span>
      ))}
    </div>
  )
}
