import { formatEta } from '../api/eta.js'
import { useNow } from '../hooks/useNow.js'
import { t } from '../i18n/index.js'

export function Countdown({ eta, small }) {
  const { label, minutes } = formatEta(eta, useNow())
  const className = `countdown${small ? ' countdown-small' : ''}`
  if (minutes === null) return <span className="countdown-remark">{label}</span>
  if (minutes === 0) return <span className={className}>{label}</span>
  return (
    <span className={className}>
      {minutes} <span className="countdown-unit">{t('eta.unit')}</span>
    </span>
  )
}

export function ApproachLine({ etas = [] }) {
  const now = useNow()
  const marks = etas.map((e) => formatEta(e, now).minutes).filter((m) => m !== null)
  return (
    <span className="approach" aria-hidden="true">
      {marks.slice(0, 2).map((minutes, i) => (
        <span
          key={i}
          className={`approach-mark${i ? ' approach-mark-later' : ''}`}
          style={{ left: `${Math.min(minutes / 20, 1) * 100}%` }}
        />
      ))}
    </span>
  )
}
