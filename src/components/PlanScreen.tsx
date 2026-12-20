import {
  figures,
  gridOf,
  isReadable,
  iso,
  monthsBetween,
  shiftDays,
  todayIso,
  type Plan,
} from '../plan/plan'

type Props = {
  plan: Plan
  page: number
  dayStart: number
  first: number
  last: number
  onMeeting: (date: string) => void
  onToggle: (date: string, planned: boolean) => void
  onClose: () => void
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export function PlanScreen({ plan, page, dayStart, first, last, onMeeting, onToggle, onClose }: Props) {
  const today = todayIso()
  const { pagesLeft, daysLeft } = figures(plan, page, first, last)
  // The day's quota is settled where the day began, so reading does not shrink it as it goes.
  const { perSession } = figures(plan, dayStart, first, last)

  return (
    <div className="screen">
      <div className="screen-top">
        <div className="screen-head">
          <h2 className="screen-title">Reading plan</h2>
          <button className="screen-close" onClick={onClose}>
            Back to the book
          </button>
        </div>

        <label className="plan-meeting">
          Meeting
          <input
            type="date"
            value={plan.meeting ?? ''}
            min={shiftDays(today, 1)}
            onChange={(event) => event.target.value && onMeeting(event.target.value)}
          />
        </label>

        <div className="plan-panel">
          <Figure value={perSession === null ? '—' : String(perSession)} label="pages per session" wide />
          <Figure value={String(pagesLeft)} label="pages left" />
          <Figure value={String(daysLeft)} label="reading days left" />
        </div>
      </div>

      {plan.meeting ? (
        <div className="plan-calendar">
          {monthsBetween(today, plan.meeting).map(({ year, month }) => (
            <div className="plan-month" key={`${year}-${month}`}>
              <span className="plan-month-name">
                {MONTHS[month - 1]} {year}
              </span>
              <div className="plan-grid">
                {WEEKDAYS.map((name, index) => (
                  <span className="plan-weekday" key={index}>
                    {name}
                  </span>
                ))}
                {gridOf(year, month).map((day, index) => {
                  if (day === null) return <span key={index} />
                  const date = iso(year, month, day)
                  if (date > plan.meeting!) return <span key={index} />
                  const meeting = date === plan.meeting
                  const open = date >= today && isReadable(plan, date)
                  return (
                    <button
                      key={index}
                      className={cell(date)}
                      disabled={!open}
                      onClick={() => onToggle(date, !plan.days[date])}
                      title={meeting ? 'Meeting' : undefined}
                    >
                      {day}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="plan-hint">Set the meeting date to lay out the days.</p>
      )}
    </div>
  )

  function cell(date: string) {
    const classes = ['plan-day']
    if (plan.days[date]) classes.push('is-planned')
    if (date === today) classes.push('is-today')
    if (date === plan.meeting) classes.push('is-meeting')
    if (date < today) classes.push('is-past')
    return classes.join(' ')
  }
}

function Figure({ value, label, wide }: { value: string; label: string; wide?: boolean }) {
  return (
    <div className={wide ? 'plan-figure is-wide' : 'plan-figure'}>
      <strong className="plan-value">{value}</strong>
      <span className="plan-label">{label}</span>
    </div>
  )
}
