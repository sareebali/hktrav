import { useEffect, useRef } from 'react'
import { formatClock, targetKey } from '../api/eta.js'
import { useLiveEtas } from '../hooks/useLiveEtas.js'
import { Countdown } from './Countdown.jsx'

function StopDetail({ variant, stop }) {
  const target = { ...variant, stopId: stop.stopId, seq: stop.seq }
  const live = useLiveEtas([target])
  const etas = live.byKey.get(targetKey(target))

  return (
    <div className="stop-body">
      <div className="stop-times" aria-live="polite">
        {etas ? (
          (etas.length ? etas.slice(0, 3) : [undefined]).map((eta, i) => (
            <span key={i}>
              <Countdown eta={eta} small={i > 0} />
              {eta?.eta && <span className="row-detail">{formatClock(eta.eta)}</span>}
            </span>
          ))
        ) : (
          <span className="countdown-remark">
            {live.error ? 'Times unavailable' : 'Loading times…'}
          </span>
        )}
      </div>
      {live.error && (
        <button type="button" className="button" onClick={live.refresh}>
          Retry
        </button>
      )}
      <p>{stop.fare === null ? 'Fare not available' : `Fare from here $${stop.fare.toFixed(1)}`}</p>
      {stop.lat !== null && (
        <div className="route-actions">
          <a
            className="button"
            href={`https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}&travelmode=walking`}
            target="_blank"
            rel="noreferrer"
          >
            Walk here
          </a>
        </div>
      )}
    </div>
  )
}

export default function StopTimeline({ variant, stops, expanded, onExpand }) {
  const current = useRef(null)
  const scrolled = useRef(false)

  // Only the first stop opened for you is scrolled to; taps stay where you are.
  useEffect(() => {
    if (scrolled.current || !current.current) return
    scrolled.current = true
    current.current.scrollIntoView?.({ block: 'center' })
  }, [expanded])

  return (
    <ol className="stops">
      {stops.map((stop) => {
        const open = stop.seq === expanded
        return (
          <li key={stop.seq} ref={open ? current : null}>
            <button
              type="button"
              className="stop-button"
              aria-expanded={open}
              onClick={() => onExpand(stop.seq)}
            >
              <span className="stop-seq">{stop.seq}</span>
              <span>{stop.name ?? 'Unnamed stop'}</span>
            </button>
            {open && <StopDetail variant={variant} stop={stop} />}
          </li>
        )
      })}
    </ol>
  )
}
