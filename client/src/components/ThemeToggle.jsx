import { useState } from 'react'

const MODES = ['system', 'light', 'dark']
const KEY = 'theme:v1'

function apply(mode) {
  if (mode === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = mode
}

const ICONS = {
  system: <path d="M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18" />,
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  dark: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />,
}

export default function ThemeToggle() {
  const [mode, setMode] = useState(() => {
    let saved
    try {
      saved = localStorage.getItem(KEY)
    } catch {
      // Storage blocked: follow the system.
    }
    const mode = MODES.includes(saved) ? saved : 'system'
    apply(mode)
    return mode
  })
  const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length]

  const change = () => {
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // The choice applies until the page closes.
    }
    apply(next)
    setMode(next)
  }

  return (
    <button
      type="button"
      className="button icon-button"
      aria-label={`Theme: ${mode}. Switch to ${next}`}
      title={`Theme: ${mode}`}
      onClick={change}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {ICONS[mode]}
      </svg>
    </button>
  )
}
