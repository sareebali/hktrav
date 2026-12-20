import { useNow } from '../hooks/useNow.js'

const DAYS = 7
const QUARTER = 15 * 60000
// Hong Kong keeps UTC+8 all year.
const OFFSET = 8 * 3600000

const local = (ms) => new Date(ms + OFFSET).toISOString()
const toTime = (day, time) => Date.parse(`${day}T${time}:00+08:00`)
const weekday = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Hong_Kong',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

function days(now) {
  return Array.from({ length: DAYS }, (_, i) => {
    const ms = now + i * 86400000
    const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : weekday.format(ms)
    return { value: local(ms).slice(0, 10), label }
  })
}

export default function LeaveTime({ at, onChange }) {
  const now = useNow()
  const day = at && local(at).slice(0, 10)
  const time = at && local(at).slice(11, 16)
  return (
    <div className="leave-time">
      <div className="segmented" role="group" aria-label="When to leave">
        <button type="button" aria-pressed={!at} onClick={() => onChange(null)}>
          Leave now
        </button>
        <button
          type="button"
          aria-pressed={Boolean(at)}
          onClick={() => !at && onChange(Math.ceil(now / QUARTER) * QUARTER)}
        >
          Leave at…
        </button>
      </div>
      {at && (
        <div className="leave-pick">
          <select
            aria-label="Day"
            className="button"
            value={day}
            onChange={(e) => onChange(toTime(e.target.value, time))}
          >
            {days(now).map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
          <input
            type="time"
            aria-label="Time"
            className="button"
            value={time}
            onChange={(e) => e.target.value && onChange(toTime(day, e.target.value))}
          />
        </div>
      )}
    </div>
  )
}
