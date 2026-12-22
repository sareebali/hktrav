import { useNow } from '../hooks/useNow.js'
import { locale, t } from '../i18n/index.js'

const DAYS = 7
const QUARTER = 15 * 60000
// Hong Kong keeps UTC+8 all year.
const OFFSET = 8 * 3600000

const local = (ms) => new Date(ms + OFFSET).toISOString()
const toTime = (day, time) => Date.parse(`${day}T${time}:00+08:00`)
const weekday = () =>
  new Intl.DateTimeFormat(locale(), {
    timeZone: 'Asia/Hong_Kong',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })

function days(now) {
  const format = weekday()
  return Array.from({ length: DAYS }, (_, i) => {
    const ms = now + i * 86400000
    const label = i === 0 ? t('plan.today') : i === 1 ? t('plan.tomorrow') : format.format(ms)
    return { value: local(ms).slice(0, 10), label }
  })
}

export default function LeaveTime({ at, onChange }) {
  const now = useNow()
  const day = at && local(at).slice(0, 10)
  const time = at && local(at).slice(11, 16)
  return (
    <div className="leave-time">
      <div className="segmented" role="group" aria-label={t('plan.when')}>
        <button type="button" aria-pressed={!at} onClick={() => onChange(null)}>
          {t('plan.leaveNow')}
        </button>
        <button
          type="button"
          aria-pressed={Boolean(at)}
          onClick={() => !at && onChange(Math.ceil(now / QUARTER) * QUARTER)}
        >
          {t('plan.leaveAt')}
        </button>
      </div>
      {at && (
        <div className="leave-pick">
          <select
            aria-label={t('plan.day')}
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
            aria-label={t('plan.time')}
            className="button"
            value={time}
            onChange={(e) => e.target.value && onChange(toTime(day, e.target.value))}
          />
        </div>
      )}
    </div>
  )
}
