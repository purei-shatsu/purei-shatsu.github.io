import { useRef, type ReactNode } from 'react'

type Props = { onFile: (file: File) => void; className: string; disabled?: boolean; children: ReactNode }

export function PickPdf({ onFile, className, disabled, children }: Props) {
  const input = useRef<HTMLInputElement>(null)

  return (
    <>
      <button className={className} disabled={disabled} onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) onFile(file)
        }}
      />
    </>
  )
}
