import { t } from '../i18n/index.js'

export default function Spinner() {
  return <span className="spinner" role="img" aria-label={t('common.loading')} />
}
