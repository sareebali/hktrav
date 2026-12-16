import { useApi } from '../hooks/useApi.js'
import ErrorState from './ErrorState.jsx'
import Skeleton from './Skeleton.jsx'

const DAYS = { WD: 'Monday to Friday', SAT: 'Saturday', SUN: 'Sun & public holidays' }

// The feed counts on past 24:00 for buses after midnight.
const clock = (time) => `${String(Number(time.slice(0, 2)) % 24).padStart(2, '0')}${time.slice(2)}`

const describe = ({ start, end, headwayMin }) =>
  end ? `${clock(start)}–${clock(end)} · every ${headwayMin} min` : clock(start)

export default function Timetable({ path }) {
  const { data, error, retry } = useApi(path)
  if (error) return <ErrorState message="Couldn’t load the timetable." onRetry={retry} />
  if (!data) return <Skeleton rows={2} />
  if (!Object.keys(DAYS).some((day) => data[day].length)) {
    return <p className="notice">Timetable not available</p>
  }
  return (
    <div className="timetable">
      {Object.entries(DAYS).map(([day, label]) => (
        <section key={day}>
          <h2>{label}</h2>
          <ul>
            {data[day].length ? (
              data[day].map((time) => <li key={describe(time)}>{describe(time)}</li>)
            ) : (
              <li>No service listed</li>
            )}
          </ul>
        </section>
      ))}
    </div>
  )
}
