const NAMES = { CTB: 'Citybus' }

export default function OperatorBadge({ operator }) {
  const label = operator
    .split('+')
    .map((o) => NAMES[o] ?? o)
    .join(' + ')
  return <span className="badge">{label}</span>
}
