import { Link } from 'react-router'
import { t } from '../i18n/index.js'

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
  const name = to.name ?? destination ?? t('journey.destination')
  return minutes ? t('journey.walkTo', { minutes, name }) : t('journey.walkToShort', { name })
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
        <span className="journey-time">{t('journey.minutes', { n: minutes })}</span>
        <span className="row-detail journey-detail">
          {children}
          <span>{fare === null ? t('route.fareNone') : t('journey.fare', { fare: fare.toFixed(1) })}</span>
          <span>{t('common.walkMetres', { n: walkMetres })}</span>
        </span>
      </button>
      {selected && (
        <ol className="steps">
          {steps.map((step, i) =>
            step.type === 'walk' ? (
              <li key={i} className="step step-walk">
                <span className="row-title">{walkText(step, destination)}</span>
                <span className="row-detail">{t('common.metres', { n: Math.round(step.metres) })}</span>
              </li>
            ) : (
              <li key={i} className="step step-bus">
                <Link
                  className="step-link"
                  to={`/route/${step.leg.co}/${step.leg.route}/${step.leg.bound}/${step.leg.serviceType}?stop=${step.leg.board.seq}`}
                >
                  <span className="strip-bus">{step.leg.route}</span>
                  <span>
                    <span className="row-title">
                      {t('journey.board', { name: step.leg.board.name })}
                    </span>
                    <span className="row-detail">
                      {t('journey.ride', {
                        destination: step.leg.destination,
                        stops: step.leg.stops,
                        n: step.leg.stops,
                        minutes: step.leg.minutes,
                        alight: step.leg.alight.name,
                      })}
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
