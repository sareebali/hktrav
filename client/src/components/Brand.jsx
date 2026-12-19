import { Link } from 'react-router'

export default function Brand() {
  return (
    <Link to="/" className="brand" aria-label="HKTrav home">
      <span className="brand-mark" aria-hidden="true">
        <span />
      </span>
      <span className="brand-name">HKTrav</span>
    </Link>
  )
}
