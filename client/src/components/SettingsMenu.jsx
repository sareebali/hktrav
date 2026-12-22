import { useEffect, useRef, useState } from 'react'
import { LANGUAGES, getLang, setLang, t } from '../i18n/index.js'
import { THEMES, readTheme, setTheme } from '../lib/theme.js'

export default function SettingsMenu() {
  const [open, setOpen] = useState(false)
  const [theme, setMode] = useState(readTheme)
  const box = useRef(null)
  const button = useRef(null)
  const lang = getLang()

  useEffect(() => {
    if (!open) return
    const outside = (e) => !box.current.contains(e.target) && setOpen(false)
    const escape = (e) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const choose = (mode) => {
    setTheme(mode)
    setMode(mode)
  }

  return (
    <div className="settings" ref={box}>
      <button
        type="button"
        ref={button}
        className="button icon-button"
        aria-label={t('settings.title')}
        title={t('settings.title')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="8" cy="17" r="2" />
        </svg>
      </button>
      {open && (
        <div className="settings-panel" role="group" aria-label={t('settings.title')}>
          <h2>{t('settings.language')}</h2>
          <div className="segmented" role="group" aria-label={t('settings.language')}>
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                lang={l.html}
                aria-pressed={l.code === lang}
                onClick={() => setLang(l.code)}
              >
                {l.name}
              </button>
            ))}
          </div>
          <h2>{t('settings.theme')}</h2>
          <div className="segmented" role="group" aria-label={t('settings.theme')}>
            {THEMES.map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={mode === theme}
                onClick={() => choose(mode)}
              >
                {t(`theme.${mode}`)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
