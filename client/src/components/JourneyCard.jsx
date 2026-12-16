import { Link } from 'react-router'

export default function JourneyCard({ journey, open, onToggle, children }) {
  const { legs, minutes, walkMetres, fare } = journey
  return (
    <>
      <button type="button" className="journey" aria-expanded={open} onClick={onToggle}>
        <span className="journey-routes">
          {legs.map((leg) => leg.route).join(' → ')}
        </span>
        <span className="journey-time">~{minutes} min</span>
        <span className="row-detail">
          <span>{walkMetres} m walk</span> ·{' '}
          <span>{fare === null ? 'Fare not available' : `$${fare.toFixed(1)}`}</span>
        </span>
        {children}
      </button>
      {open && (
        <ol className="legs">
          {legs.map((leg) => (
            <li key={`${leg.co}|${leg.route}|${leg.board.stopId}`}>
              <Link
                className="row-link"
                to={`/route/${leg.co}/${leg.route}/${leg.bound}/${leg.serviceType}?stop=${leg.board.seq}`}
              >
                <span className="route-number">{leg.route}</span>
                <span>
                  <span className="row-title">Board at {leg.board.name}</span>
                  <span className="row-detail">
                    Alight at {leg.alight.name} · {leg.stops} stops
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}
