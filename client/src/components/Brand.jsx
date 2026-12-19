import { Link } from 'react-router'

export default function Brand() {
  return (
    <Link to="/" className="brand" aria-label="HKTrav home" title="HKTrav">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" className="brand-tile" />
        <path d="M16 6a10 10 0 1 1-9.4 6.6" className="brand-ring" />
        <circle cx="16" cy="16" r="3.4" className="brand-dot" />
      </svg>
    </Link>
  )
}
