import { Link } from 'react-router'
import { targetKey, variantKey } from '../api/eta.js'
import { dropRepeats } from '../lib/nearby.js'
import { Countdown } from './Countdown.jsx'
import Spinner from './Spinner.jsx'

export default function StopList({ stops, etasByKey, stale, unavailable }) {
  return stops.map((stop) => (
    <section key={`${stop.co}|${stop.stopId}`}>
      <h2>
        <Link to={`/stop/${stop.co}/${stop.stopId}`}>{stop.name}</Link>
        <span>{stop.distance} m</span>
      </h2>
      <ul className={stale ? 'rows is-stale' : 'rows'}>
        {dropRepeats(
          stop.routes.map((r) => ({ ...r, co: stop.co, stopId: stop.stopId })),
          etasByKey,
        ).map((r) => {
          const etas = etasByKey.get(targetKey(r))
          return (
            <li key={`${variantKey(r)}|${r.seq}`}>
              <Link
                className="row-link"
                to={`/route/${r.co}/${r.route}/${r.bound}/${r.serviceType}?stop=${r.seq}`}
              >
                <span className="route-number">{r.route}</span>
                <span>
                  <span className="row-title">to {r.destination}</span>
                  {r.serviceType > 1 && <span className="row-detail">Special {r.serviceType}</span>}
                </span>
                <span className="times">
                  {etas ? (
                    <Countdown eta={etas[0]} small />
                  ) : (
                    <span className="countdown-remark">
                      {unavailable ? 'Times unavailable' : <Spinner />}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  ))
}
