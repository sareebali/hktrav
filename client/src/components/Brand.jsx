import { Link } from 'react-router'

export default function Brand() {
  return (
    <Link to="/" className="brand" aria-label="HKTrav home" title="HKTrav">
      <svg viewBox="4 4 24 24" aria-hidden="true">
        <path d="M16 6a10 10 0 1 1-9.4 6.6" className="brand-ring" />
        <circle cx="16" cy="16" r="3.4" className="brand-dot" />
      </svg>
    </Link>
  )
}
