import { Link } from 'react-router'

function Walker() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="walker">
      <circle cx="13" cy="4" r="2" />
      <path d="M10 22l2-7 3 3v6M9 12l1-4 3-1 3 4 3 1M12 7l-2 5" />
    </svg>
  )
}

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="strip-gap">
      <path d="M9 6l6 6-6 6" />
    </svg>
  )
}

function walkText({ minutes, to }, destination) {
  const name = to.name ?? destination ?? 'your destination'
  return minutes ? `Walk ${minutes} min to ${name}` : `Walk to ${name}`
}

export default function JourneyCard({ journey, selected, onSelect, destination, children }) {
  const { steps, minutes, walkMetres, fare } = journey
  return (
    <>
      <button type="button" className="journey" aria-pressed={selected} onClick={onSelect}>
        <span className="journey-strip">
          {steps.map((step, i) => (
            <span key={i} className="strip-step">
              {i > 0 && <Chevron />}
              {step.type === 'walk' ? (
                <span className="strip-walk">
                  <Walker />
                  {step.minutes > 0 && step.minutes}
                </span>
              ) : (
                <span className="strip-bus">{step.leg.route}</span>
              )}
            </span>
          ))}
        </span>
        <span className="journey-time">{minutes} min</span>
        <span className="row-detail journey-detail">
          {children}
          <span>{fare === null ? 'Fare not available' : `$${fare.toFixed(1)}`}</span>
          <span>{walkMetres} m walk</span>
        </span>
      </button>
      {selected && (
        <ol className="steps">
          {steps.map((step, i) =>
            step.type === 'walk' ? (
              <li key={i} className="step step-walk">
                <span className="row-title">{walkText(step, destination)}</span>
                <span className="row-detail">{Math.round(step.metres)} m</span>
              </li>
            ) : (
              <li key={i} className="step step-bus">
                <Link
                  className="step-link"
                  to={`/route/${step.leg.co}/${step.leg.route}/${step.leg.bound}/${step.leg.serviceType}?stop=${step.leg.board.seq}`}
                >
                  <span className="strip-bus">{step.leg.route}</span>
                  <span>
                    <span className="row-title">Board at {step.leg.board.name}</span>
                    <span className="row-detail">
                      Towards {step.leg.destination} · {step.leg.stops} stops, about{' '}
                      {step.leg.minutes} min · Get off at {step.leg.alight.name}
                    </span>
                  </span>
                </Link>
              </li>
            ),
          )}
        </ol>
      )}
    </>
  )
}
