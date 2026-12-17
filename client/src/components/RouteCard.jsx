import { Link } from 'react-router'
import { formatEta } from '../api/eta.js'
import { useNow } from '../hooks/useNow.js'
import { ApproachLine, Countdown } from './Countdown.jsx'
import OperatorBadge from './OperatorBadge.jsx'
import ScheduledNote from './ScheduledNote.jsx'
import Spinner from './Spinner.jsx'

export default function RouteCard({ card, detail, etas, unavailable }) {
  const { co, route, bound, serviceType, seq, destination, operator, stopName } = card
  const now = useNow()
  const scheduled = (etas ?? [])
    .slice(0, 2)
    .filter((e) => e.eta && /scheduled/i.test(e.remark))
    .map((e) => formatEta(e, now).label)

  return (
    <>
      <Link className="row-link" to={`/route/${co}/${route}/${bound}/${serviceType}?stop=${seq}`}>
        <span className="route-number">{route}</span>
        <span>
          <span className="row-title">to {destination}</span>
          <span className="row-detail">{stopName}</span>
          <span className="row-detail">
            {detail && <span>{detail}</span>} <OperatorBadge operator={operator} />
            {serviceType > 1 && <span> Special {serviceType}</span>}
          </span>
        </span>
        <span className="times">
          {etas ? (
            <>
              <Countdown eta={etas[0]} />
              {etas[1]?.eta && <Countdown eta={etas[1]} small />}
            </>
          ) : (
            <span className="countdown-remark">
              {unavailable ? 'Times unavailable' : <Spinner />}
            </span>
          )}
        </span>
        <ApproachLine etas={etas} />
      </Link>
      {scheduled.length > 0 && <ScheduledNote label={`Scheduled: ${scheduled.join(', ')}`} />}
    </>
  )
}
