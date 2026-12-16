import { Link } from 'react-router'
import { targetKey, variantKey } from '../api/eta.js'
import { Countdown } from './Countdown.jsx'

export default function StopList({ stops, etasByKey, stale }) {
  return stops.map((stop) => (
    <section key={`${stop.co}|${stop.stopId}`}>
      <h2>
        <Link to={`/stop/${stop.co}/${stop.stopId}`}>{stop.name}</Link>
        <span>{stop.distance} m</span>
      </h2>
      <ul className={stale ? 'rows is-stale' : 'rows'}>
        {stop.routes.map((r) => {
          const etas = etasByKey.get(targetKey({ ...r, stopId: stop.stopId }))
          return (
            <li key={`${variantKey(r)}|${r.seq}`}>
              <Link
                className="row-link"
                to={`/route/${r.co}/${r.route}/${r.bound}/${r.serviceType}?stop=${r.seq}`}
              >
                <span className="route-number">{r.route}</span>
                <span className="row-title">to {r.destination}</span>
                <span className="times">{etas && <Countdown eta={etas[0]} small />}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  ))
}
