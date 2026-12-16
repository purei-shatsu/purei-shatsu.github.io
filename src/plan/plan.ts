export type Plan = { meeting?: string; days: Record<string, boolean> }

export type Figures = { pagesLeft: number; daysLeft: number; perSession: number | null }

export const EMPTY: Plan = { days: {} }

export function iso(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

// Dates are compared as plain strings everywhere, so they are built from local parts and never from toISOString.
export function todayIso() {
  const now = new Date()
  return iso(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

// Local midnight as a timestamp: where the log is cut to find the page today started on.
export function startOfToday() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
}

export function shiftDays(date: string, by: number) {
  const [year, month, day] = date.split('-').map(Number)
  const moved = new Date(year, month - 1, day + by)
  return iso(moved.getFullYear(), moved.getMonth() + 1, moved.getDate())
}

export function plannedDays(plan: Plan) {
  return Object.keys(plan.days).filter((date) => plan.days[date])
}

export function isReadable(plan: Plan, date: string) {
  return !plan.meeting || date < plan.meeting
}

// A planned day that went by unread stops counting, which is what pushes the average up.
export function daysLeft(plan: Plan, from: string) {
  return plannedDays(plan).filter((date) => date >= from && isReadable(plan, date)).length
}

export function figures(plan: Plan, page: number, first: number, last: number): Figures {
  const pagesLeft = Math.max(0, last - Math.max(page, first) + 1)
  const days = daysLeft(plan, todayIso())
  return { pagesLeft, daysLeft: days, perSession: days > 0 ? Math.ceil(pagesLeft / days) : null }
}

export function monthsBetween(from: string, to: string) {
  const [fromYear, fromMonth] = from.split('-').map(Number)
  const [toYear, toMonth] = to.split('-').map(Number)
  const months: { year: number; month: number }[] = []
  for (let year = fromYear, month = fromMonth; year * 12 + month <= toYear * 12 + toMonth; month++) {
    if (month > 12) {
      month = 1
      year++
    }
    months.push({ year, month })
  }
  return months
}

// Leading nulls put the 1st under its weekday, with the week starting on Sunday.
export function gridOf(year: number, month: number) {
  const cells: (number | null)[] = Array(new Date(year, month - 1, 1).getDay()).fill(null)
  const length = new Date(year, month, 0).getDate()
  for (let day = 1; day <= length; day++) cells.push(day)
  return cells
}
