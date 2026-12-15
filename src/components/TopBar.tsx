type Props = { title: string; page: number; pageCount: number }

export function TopBar({ title, page, pageCount }: Props) {
  return (
    <header className="topbar">
      <span className="topbar-title">{title}</span>
      {pageCount > 0 && (
        <span className="topbar-page">
          {page} / {pageCount}
        </span>
      )}
    </header>
  )
}
