import { useApi } from '../hooks/useApi.js'
import ErrorState from './ErrorState.jsx'
import Skeleton from './Skeleton.jsx'
import { t } from '../i18n/index.js'

const DAYS = ['WD', 'SAT', 'SUN']

// The feed counts on past 24:00 for buses after midnight.
const clock = (time) => `${String(Number(time.slice(0, 2)) % 24).padStart(2, '0')}${time.slice(2)}`

const describe = ({ start, end, headwayMin }) =>
  end ? `${clock(start)}–${clock(end)} · ${t('timetable.every', { n: headwayMin })}` : clock(start)

export default function Timetable({ path }) {
  const { data, error, retry } = useApi(path)
  if (error) return <ErrorState message={t('timetable.loadFailed')} onRetry={retry} />
  if (!data) return <Skeleton rows={2} />
  if (!DAYS.some((day) => data[day].length)) {
    return <p className="notice">{t('timetable.none')}</p>
  }
  return (
    <div className="timetable">
      {DAYS.map((day) => (
        <section key={day}>
          <h2>{t(`timetable.${day}`)}</h2>
          <ul>
            {data[day].length ? (
              data[day].map((time, i) => <li key={i}>{describe(time)}</li>)
            ) : (
              <li>{t('timetable.noService')}</li>
            )}
          </ul>
        </section>
      ))}
    </div>
  )
}
