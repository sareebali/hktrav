import { LANGUAGES, getLang, setLang, t } from '../i18n/index.js'

const SHORT = { en: 'EN', tc: '繁', sc: '简' }

// Cycles through the languages, like the theme button does through its modes.
export default function LanguageToggle() {
  const index = LANGUAGES.findIndex((l) => l.code === getLang())
  const current = LANGUAGES[index]
  const next = LANGUAGES[(index + 1) % LANGUAGES.length]
  const label = t('lang.switchTo', { name: current.name, next: next.name })

  return (
    <button
      type="button"
      className="button icon-button lang-toggle"
      lang={current.html}
      aria-label={label}
      title={t('lang.label')}
      onClick={() => setLang(next.code)}
    >
      {SHORT[current.code]}
    </button>
  )
}
