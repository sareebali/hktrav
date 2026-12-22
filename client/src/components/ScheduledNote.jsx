import { useState } from 'react'
import { t } from '../i18n/index.js'

export default function ScheduledNote({ label = t('eta.scheduled') }) {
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
          {t('eta.scheduledHelp')}
        </span>
      )}
    </span>
  )
}
