import { useState } from 'react'

export default function ScheduledNote({ label = 'Scheduled' }) {
  const [open, setOpen] = useState(false)
  const [hover, setHover] = useState(false)
  // A tap also fires pointer events, which would cancel the click.
  const mouse = (value) => (e) => e.pointerType === 'mouse' && setHover(value)

  return (
    <span className="scheduled" onPointerEnter={mouse(true)} onPointerLeave={mouse(false)}>
      <button
        type="button"
        className="scheduled-tag"
        aria-expanded={open || hover}
        onClick={() => setOpen(!open)}
      >
        {label}
      </button>
      {(open || hover) && (
        <span className="scheduled-help" role="note">
          From the timetable, not a tracked bus. It may come earlier or later.
        </span>
      )}
    </span>
  )
}
