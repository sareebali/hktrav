export default function RemoveButton({ label, onClick }) {
  return (
    <button
      type="button"
      className="remove-button"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 7l10 10M17 7L7 17" />
      </svg>
    </button>
  )
}
