import { t } from '../i18n/index.js'

export default function OperatorBadge({ operator }) {
  const label = operator
    .split('+')
    .map((o) => {
      const name = t(`operator.${o}`)
      return name.startsWith('operator.') ? o : name
    })
    .join(' + ')
  return <span className="badge">{label}</span>
}
