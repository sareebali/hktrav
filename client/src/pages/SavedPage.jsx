import { targetKey } from '../api/eta.js'
import EmptyState from '../components/EmptyState.jsx'
import RouteCard from '../components/RouteCard.jsx'
import StaleNotice from '../components/StaleNotice.jsx'
import Star from '../components/Star.jsx'
import { useFavourites } from '../hooks/useFavourites.js'
import { useLiveEtas } from '../hooks/useLiveEtas.js'

export default function SavedPage() {
  const { items, move, remove } = useFavourites()
  const live = useLiveEtas(items)

  return (
    <>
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
          <li key={item.id}>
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
    </>
  )
}
