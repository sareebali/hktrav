import { Link } from 'react-router'
import { ApproachLine, Countdown } from './Countdown.jsx'
import OperatorBadge from './OperatorBadge.jsx'
import Spinner from './Spinner.jsx'

export default function RouteCard({ card, detail, etas, unavailable }) {
  const { co, route, bound, serviceType, seq, destination, operator, stopName } = card
  return (
    <Link className="row-link" to={`/route/${co}/${route}/${bound}/${serviceType}?stop=${seq}`}>
      <span className="route-number">{route}</span>
      <span>
        <span className="row-title">to {destination}</span>
        <span className="row-detail">{stopName}</span>
        <span className="row-detail">
          {detail && <span>{detail}</span>} <OperatorBadge operator={operator} />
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
  )
}
