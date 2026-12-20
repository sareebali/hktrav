import { useState } from 'react'
import { Link } from 'react-router'
import { targetKey } from '../api/eta.js'
import EmptyState from '../components/EmptyState.jsx'
import MapPane from '../components/MapPane.jsx'
import RouteCard from '../components/RouteCard.jsx'
import StaleNotice from '../components/StaleNotice.jsx'
import Star from '../components/Star.jsx'
import { useFavourites } from '../hooks/useFavourites.js'
import { useLiveEtas } from '../hooks/useLiveEtas.js'
import { useSavedPlaces } from '../hooks/useSavedPlaces.js'

export default function SavedPage() {
  const { items, move, remove } = useFavourites()
  const live = useLiveEtas(items)
  const { places, remove: forget } = useSavedPlaces()
  const [dragged, setDragged] = useState(null)
  const drop = (index) => {
    const from = items.findIndex((i) => i.id === dragged)
    if (from >= 0) move(dragged, index - from)
  }

  return (
    <>
      <MapPane
        dots={places.map((p) => ({ key: p.label, lat: p.lat, lng: p.lng, label: p.label }))}
      />
      <div className="toolbar">
        <h1>Saved buses</h1>
      </div>
      {!items.length && (
        <EmptyState>
          <span>
            Tap <Star /> Save on any stop to keep its buses here.
          </span>
        </EmptyState>
      )}
      <StaleNotice live={live} />
      <ul className={live.stale ? 'rows is-stale' : 'rows'}>
        {items.map((item, i) => (
          <li
            key={item.id}
            draggable
            onDragStart={() => setDragged(item.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              drop(i)
            }}
          >
            <RouteCard
              card={item}
              etas={live.byKey.get(targetKey(item))}
              unavailable={Boolean(live.error)}
            />
            <div className="saved-controls">
              <button
                type="button"
                className="button"
                aria-label={`Move route ${item.route} up`}
                disabled={i === 0}
                onClick={() => move(item.id, -1)}
              >
                Up
              </button>
              <button
                type="button"
                className="button"
                aria-label={`Move route ${item.route} down`}
                disabled={i === items.length - 1}
                onClick={() => move(item.id, 1)}
              >
                Down
              </button>
              <button
                type="button"
                className="button"
                aria-label={`Remove route ${item.route}`}
                onClick={() => remove(item.id)}
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
      {places.length > 0 && (
        <>
          <h2>Saved places</h2>
          <ul className="rows">
            {places.map((place) => {
              const { lat, lng, label } = place
              return (
                <li key={label} className="place">
                  <span className="row-title">{label}</span>
                  {place.name !== label && <span className="row-detail">{place.name}</span>}
                  <div className="route-actions">
                    <Link
                      className="button"
                      to={`/?${new URLSearchParams({ lat, lng, name: label })}`}
                    >
                      Buses near here
                    </Link>
                    <Link
                      className="button"
                      to={`/plan?${new URLSearchParams({ toLat: lat, toLng: lng, toName: label })}`}
                    >
                      Plan a trip here
                    </Link>
                    <button
                      type="button"
                      className="button"
                      aria-label={`Remove ${label}`}
                      onClick={() => forget(label)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </>
  )
}
