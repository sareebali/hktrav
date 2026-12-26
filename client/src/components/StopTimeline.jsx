import { useEffect, useRef } from 'react'
import { formatClock, isScheduled, targetKey } from '../api/eta.js'
import { useFavourites } from '../hooks/useFavourites.js'
import { Countdown } from './Countdown.jsx'
import OperatorBadge from './OperatorBadge.jsx'
import ScheduledNote from './ScheduledNote.jsx'
import Spinner from './Spinner.jsx'
import StaleNotice from './StaleNotice.jsx'
import Star from './Star.jsx'
import { t } from '../i18n/index.js'

export const stopTarget = (variant, stop) => ({
  ...variant,
  stopId: stop.stopId,
  seq: stop.seq,
  partnerStopId: stop.partnerStopId,
  partnerBound: stop.partnerBound,
})

function StopDetail({ variant, stop, live }) {
  const target = stopTarget(variant, stop)
  const etas = live.byKey.get(targetKey(target))
  const favourites = useFavourites()
  const id = targetKey(target)
  const saved = favourites.has(id)
  const toggle = () =>
    saved ? favourites.remove(id) : favourites.add({ ...target, id, stopName: stop.name })

  return (
    <div className="stop-body">
      <div className={live.stale ? 'stop-times is-stale' : 'stop-times'} aria-live="polite">
        {etas ? (
          (etas.length ? etas.slice(0, 3) : [undefined]).map((eta, i) => (
            <span key={i}>
              <Countdown eta={eta} small={i > 0} />
              {eta?.eta && <span className="row-detail">{formatClock(eta.eta)}</span>}
              {stop.partnerStopId && eta && <OperatorBadge operator={eta.co} />}
              {eta?.eta && isScheduled(eta) && <ScheduledNote />}
            </span>
          ))
        ) : (
          <span className="countdown-remark">
            {live.error ? (
              t('eta.unavailable')
            ) : (
              <>
                <Spinner /> {t('eta.loading')}
              </>
            )}
          </span>
        )}
      </div>
      <StaleNotice live={live} />
      {live.error && (
        <button type="button" className="button" onClick={live.refresh}>
          {t('common.retry')}
        </button>
      )}
      <p>
        {stop.fare === null
          ? t('route.fareNone')
          : t('route.fareFrom', { fare: stop.fare.toFixed(1) })}
      </p>
      <div className="route-actions">
        <button type="button" className="button" aria-pressed={saved} onClick={toggle}>
          <Star filled={saved} />
          {saved ? t('common.saved') : t('common.save')}
        </button>
        {stop.lat !== null && (
          <a
            className="button"
            href={`https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}&travelmode=walking`}
            target="_blank"
            rel="noreferrer"
          >
            {t('route.walkHere')}
          </a>
        )}
      </div>
    </div>
  )
}

// The open stop's times come from the page, which shares them with the map.
export default function StopTimeline({ variant, stops, expanded, onExpand, live }) {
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
              <span>{stop.name ?? t('route.unnamedStop')}</span>
            </button>
            {open && <StopDetail variant={variant} stop={stop} live={live} />}
          </li>
        )
      })}
    </ol>
  )
}
