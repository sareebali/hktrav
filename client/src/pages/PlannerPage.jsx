import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { targetKey } from '../api/eta.js'
import { Countdown } from '../components/Countdown.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ErrorState from '../components/ErrorState.jsx'
import JourneyCard from '../components/JourneyCard.jsx'
import MapPane from '../components/MapPane.jsx'
import Skeleton from '../components/Skeleton.jsx'
import StaleNotice from '../components/StaleNotice.jsx'
import { useApi } from '../hooks/useApi.js'
import { useGeolocation } from '../hooks/useGeolocation.js'
import { useLiveEtas } from '../hooks/useLiveEtas.js'
import { useSavedPlaces } from '../hooks/useSavedPlaces.js'

const SORTS = { time: 'Fastest', fare: 'Cheapest', stops: 'Fewest stops' }
const LABELS = ['Home', 'Work']

function readEnd(params, end) {
  const lat = Number(params.get(`${end}Lat`) || NaN)
  const lng = Number(params.get(`${end}Lng`) || NaN)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { lat, lng, name: params.get(`${end}Name`) || 'Chosen point' }
}

const firstBus = ({ legs: [leg] }) => ({
  ...leg,
  stopId: leg.board.stopId,
  seq: leg.board.seq,
  partnerStopId: leg.board.partnerStopId,
  partnerBound: leg.board.partnerBound,
})

export default function PlannerPage() {
  const [params, setParams] = useSearchParams()
  const chosenFrom = readEnd(params, 'from')
  const to = readEnd(params, 'to')
  const geo = useGeolocation({ enabled: !chosenFrom })
  const from = chosenFrom ?? (geo.coords && { ...geo.coords, name: 'My location' })
  const [sort, setSort] = useState('time')
  const [open, setOpen] = useState(null)
  const saved = useSavedPlaces()

  const round = (n) => Number(n.toFixed(4))
  const path =
    from && to
      ? `/api/plan?fromLat=${round(from.lat)}&fromLng=${round(from.lng)}&toLat=${round(to.lat)}&toLng=${round(to.lng)}&sort=${sort}`
      : null
  const plan = useApi(path)
  const journeys = plan.data?.journeys
  const live = useLiveEtas((journeys ?? []).map(firstBus))

  const setEnds = (start, end) => {
    const next = new URLSearchParams()
    for (const [key, point] of [
      ['from', start],
      ['to', end],
    ]) {
      if (!point) continue
      next.set(`${key}Lat`, point.lat)
      next.set(`${key}Lng`, point.lng)
      next.set(`${key}Name`, point.name)
    }
    setParams(next, { replace: true })
  }

  const pickLink = (end) => {
    const next = new URLSearchParams(params)
    next.set('pick', end)
    return `/search?${next}`
  }

  const field = (end, label, value) => (
    <Link className="place-field" to={pickLink(end)}>
      <span className="row-detail">{label}</span> <span className="row-title">{value}</span>
    </Link>
  )

  const shown = journeys?.[open ?? 0]
  const map = {
    lines: shown?.legs.map((leg) => leg.path) ?? [],
    dots: [from, to].flatMap((p, i) =>
      p ? [{ key: i, lat: p.lat, lng: p.lng, label: p.name, focused: i === 1 }] : [],
    ),
  }
  const canSave = to && !saved.places.some((p) => p.lat === to.lat && p.lng === to.lng)

  return (
    <>
      <MapPane {...map} />
      <div className="toolbar">
        <h1>Plan a trip</h1>
      </div>
      <div className="planner-ends">
        {field('from', 'From', from?.name ?? (geo.loading ? 'Finding you…' : 'Choose a start'))}
        {field('to', 'To', to?.name ?? 'Choose a destination')}
        <button
          type="button"
          className="button"
          aria-label="Swap from and to"
          disabled={!from && !to}
          onClick={() => setEnds(to, from)}
        >
          Swap
        </button>
      </div>
      {saved.places.length > 0 && (
        <div className="places" role="group" aria-label="Saved places">
          {saved.places.map((p) => (
            <button key={p.label} type="button" className="button" onClick={() => setEnds(from, p)}>
              To {p.label}
            </button>
          ))}
        </div>
      )}
      {canSave && (
        <div className="places">
          {LABELS.map((label) => (
            <button
              key={label}
              type="button"
              className="button"
              onClick={() => saved.save({ label, name: to.name, lat: to.lat, lng: to.lng })}
            >
              Save as {label}
            </button>
          ))}
        </div>
      )}
      {path && (
        <>
          <div className="toolbar">
            <div className="segmented" role="group" aria-label="Sort journeys">
              {Object.entries(SORTS).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={sort === value}
                  onClick={() => {
                    setSort(value)
                    setOpen(null)
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {plan.loading && <Skeleton />}
          {plan.error && <ErrorState message="Couldn’t plan this trip." onRetry={plan.retry} />}
          {journeys && !journeys.length && (
            <EmptyState>
              No buses running now make this trip within walking distance. Try again later, or a
              nearby landmark.
            </EmptyState>
          )}
          <StaleNotice live={live} />
          <ul className={live.stale ? 'rows is-stale' : 'rows'}>
            {journeys?.map((journey, i) => {
              const etas = live.byKey.get(targetKey(firstBus(journey)))
              return (
                <li key={journey.legs.map((l) => `${l.co}${l.route}${l.bound}`).join()}>
                  <JourneyCard
                    journey={journey}
                    open={open === i}
                    onToggle={() => setOpen(open === i ? null : i)}
                  >
                    {etas && (
                      <span className="journey-next">
                        Next {journey.legs[0].route} <Countdown eta={etas[0]} small />
                      </span>
                    )}
                  </JourneyCard>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </>
  )
}
