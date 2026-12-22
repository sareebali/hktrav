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
import { t } from '../i18n/index.js'
import { useLocalNames } from '../hooks/useLocalNames.js'

export default function SavedPage() {
  const { items, move, remove } = useFavourites()
  const named = useLocalNames(items)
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
        <h1>{t('saved.title')}</h1>
      </div>
      {!items.length && (
        <EmptyState>
          <span>
            {t('saved.empty', { star: '{star}' })
              .split('{star}')
              .flatMap((part, i) => (i ? [<Star key="star" />, part] : [part]))}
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
              card={named[i]}
              etas={live.byKey.get(targetKey(item))}
              unavailable={Boolean(live.error)}
            />
            <div className="saved-controls">
              <button
                type="button"
                className="button"
                aria-label={t('saved.moveUp', { route: item.route })}
                disabled={i === 0}
                onClick={() => move(item.id, -1)}
              >
                {t('common.up')}
              </button>
              <button
                type="button"
                className="button"
                aria-label={t('saved.moveDown', { route: item.route })}
                disabled={i === items.length - 1}
                onClick={() => move(item.id, 1)}
              >
                {t('common.down')}
              </button>
              <button
                type="button"
                className="button"
                aria-label={t('saved.removeRoute', { route: item.route })}
                onClick={() => remove(item.id)}
              >
                {t('common.remove')}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {places.length > 0 && (
        <>
          <h2>{t('saved.places')}</h2>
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
                      {t('stop.busesNear')}
                    </Link>
                    <Link
                      className="button"
                      to={`/plan?${new URLSearchParams({ toLat: lat, toLng: lng, toName: label })}`}
                    >
                      {t('saved.planHere')}
                    </Link>
                    <button
                      type="button"
                      className="button"
                      aria-label={t('saved.removePlace', { label })}
                      onClick={() => forget(label)}
                    >
                      {t('common.remove')}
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
