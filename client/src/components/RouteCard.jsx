import { Link } from 'react-router'
import { formatEta, isScheduled } from '../api/eta.js'
import { useNow } from '../hooks/useNow.js'
import { ApproachLine, Countdown } from './Countdown.jsx'
import OperatorBadge from './OperatorBadge.jsx'
import ScheduledNote from './ScheduledNote.jsx'
import Spinner from './Spinner.jsx'
import { t } from '../i18n/index.js'

export default function RouteCard({ card, detail, etas, unavailable }) {
  const { co, route, bound, serviceType, seq, destination, operator, stopName } = card
  const now = useNow()
  const scheduled = (etas ?? [])
    .slice(0, 2)
    .filter((e) => e.eta && isScheduled(e))
    .map((e) => formatEta(e, now).label)

  return (
    <>
      <Link className="row-link" to={`/route/${co}/${route}/${bound}/${serviceType}?stop=${seq}`}>
        <span className="route-number">{route}</span>
        <span>
          <span className="row-title">{t('route.to', { destination })}</span>
          <span className="row-detail">{stopName}</span>
          <span className="row-detail">
            {detail && <span>{detail}</span>} <OperatorBadge operator={operator} />
            {serviceType > 1 && <span> {t('route.special', { n: serviceType })}</span>}
          </span>
        </span>
        <span className="times">
          {etas ? (
            <>
              <Countdown eta={etas[0]} />
              {etas[1]?.eta && <Countdown eta={etas[1]} small />}
            </>
          ) : (
            <span className="countdown-remark">
              {unavailable ? t('eta.unavailable') : <Spinner />}
            </span>
          )}
        </span>
        <ApproachLine etas={etas} />
      </Link>
      {scheduled.length > 0 && <ScheduledNote label={t('eta.scheduledList', { times: scheduled.join(', ') })} />}
    </>
  )
}
