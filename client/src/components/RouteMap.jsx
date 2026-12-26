import { useState } from 'react'
import { formatEta } from '../api/eta.js'
import { useLiveCoords } from '../hooks/useLiveCoords.js'
import { useNow } from '../hooks/useNow.js'
import { estimateBuses } from '../lib/busPosition.js'
import { metres } from '../lib/nearestStop.js'
import { load, save } from '../lib/storage.js'
import { locale, t } from '../i18n/index.js'

const MOVING = 'liveBuses:v1'
const TICK = 1000
// Matches the planner: 80 m a minute, and a third more than the straight line for corners.
const WALK_PER_MINUTE = 80
const DETOUR = 1.3
const HERE = 30
const WALKABLE = 3000

function distance(m) {
  const km = m >= 1000
  return new Intl.NumberFormat(locale(), {
    style: 'unit',
    unit: km ? 'kilometer' : 'meter',
    unitDisplay: 'short',
    maximumFractionDigits: km ? 1 : 0,
  }).format(km ? m / 1000 : Math.round(m / 10) * 10)
}

function away(you, stop) {
  if (!you || stop?.lat == null) return null
  const m = metres(you, stop)
  if (m < HERE) return t('route.youHere')
  if (m > WALKABLE) return t('route.youFar', { distance: distance(m) })
  return t('route.youAway', {
    distance: distance(m),
    n: Math.max(1, Math.round((m * DETOUR) / WALK_PER_MINUTE)),
  })
}

const minutes = (n) => (Math.ceil(n) ? t('eta.min', { n: Math.ceil(n) }) : t('eta.now'))

function nextBuses(live, etas, now) {
  if (!etas) return live.error ? t('eta.unavailable') : t('eta.loading')
  const [first, second] = etas
  // Without a time the operator's own note is the whole answer, like "No buses scheduled".
  if (!first?.eta) return formatEta(first, now).label
  const next = t('route.mapNext', { time: formatEta(first, now).label })
  if (!second?.eta) return next
  return `${next} · ${t('route.mapThen', { time: formatEta(second, now).label })}`
}

// The route on the map, with the chosen stop's next buses, how far you are from it, and where
// its next two buses probably are.
export default function RouteMap({ View, map, path, stops, stop, live, etas, fallback, onSelect }) {
  // Buses glide each second; the minutes move on with the stop list's, on the same 15 s clock.
  const now = useNow(TICK)
  const shownNow = useNow()
  const you = useLiveCoords() ?? fallback
  const [moving, setMoving] = useState(() => load(MOVING, true, (v) => typeof v === 'boolean'))
  const located = stops.filter((s) => s.lat !== null)
  const buses = moving
    ? estimateBuses({ path, stops: located, seq: stop?.seq, etas, now }).map((bus) => ({
        ...bus,
        label: bus.waiting
          ? t('route.busWaiting')
          : minutes(bus.minutes + (now - shownNow) / 60000),
      }))
    : []
  const toggle = () => {
    save(MOVING, !moving)
    setMoving(!moving)
  }
  const distanceText = away(you, stop)
  // A bus still at the start of the route could be far off, so only one on its way is framed.
  const coming = buses.find((b) => !b.waiting)
  const frame = stop?.lat != null && {
    key: `${stop.seq}|${coming ? 'bus' : ''}`,
    points: [stop, ...(coming ? [coming] : [])],
  }

  return (
    <View
      {...map}
      focus={frame ? undefined : map.focus}
      frame={frame || undefined}
      buses={buses}
      onDotClick={(key) => onSelect(Number(key))}
    >
      {stop && (
        <section className="route-map-card" aria-label={stop.name ?? t('route.unnamedStop')}>
          <div className="route-map-head">
            <p className="row-title">{stop.name ?? t('route.unnamedStop')}</p>
            <button
              type="button"
              className="switch"
              role="switch"
              aria-checked={moving}
              onClick={toggle}
            >
              {t('route.liveBuses')}
            </button>
          </div>
          <p className="route-map-next" aria-live="polite">
            {nextBuses(live, etas, shownNow)}
          </p>
          {distanceText && <p className="row-detail">{distanceText}</p>}
          {moving && buses.length > 0 && (
            <p className="row-detail route-map-note">{t('route.estimated')}</p>
          )}
        </section>
      )}
    </View>
  )
}
