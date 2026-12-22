import { Link } from 'react-router'
import { formatEta, targetKey, variantKey } from '../api/eta.js'
import { useLiveEtas } from '../hooks/useLiveEtas.js'
import { dropRepeats } from '../lib/nearby.js'
import { Countdown } from './Countdown.jsx'
import { t } from '../i18n/index.js'

const SHOWN = 4

// Sits over the map rather than covering it, so the map stays in reach.
export default function StopSheet({ stop, onClose }) {
  const cards = stop.routes.map((r) => ({ ...r, stopId: stop.stopId }))
  const live = useLiveEtas(cards)
  const next = (card) => {
    const eta = live.byKey.get(targetKey(card))?.find((e) => e.eta)
    return eta ? Date.parse(eta.eta) : Infinity
  }
  const shown = dropRepeats(cards, live.byKey)
    .sort((a, b) => next(a) - next(b))
    .slice(0, SHOWN)

  return (
    <section className="stop-sheet" aria-labelledby="stop-sheet-name">
      <div className="stop-sheet-head">
        <h2 id="stop-sheet-name">{stop.name}</h2>
        <button type="button" className="map-control" aria-label={t('common.close')} onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <ul className="stop-sheet-routes">
        {shown.map((card) => {
          const eta = live.byKey.get(targetKey(card))?.[0]
          return (
            <li key={`${variantKey(card)}|${card.seq}`}>
              <span className="strip-bus">{card.route}</span>
              <span className="stop-sheet-place">
                <span className="row-detail">{t('route.to', { destination: card.destination })}</span>
                {/* A note like "only operates on school days" is too long for the time column. */}
                {eta && !eta.eta && <span className="row-detail">{formatEta(eta).label}</span>}
              </span>
              {eta?.eta ? <Countdown eta={eta} small /> : <span />}
            </li>
          )
        })}
      </ul>
      {cards.length > SHOWN && <p className="row-detail">{t('stop.moreRoutes', { n: cards.length - SHOWN })}</p>}
      <Link className="button" to={`/stop/${stop.co}/${stop.stopId}`}>
        {t('stop.open')}
      </Link>
    </section>
  )
}
