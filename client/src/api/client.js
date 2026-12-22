import { getLang } from '../i18n/index.js'

const BASE = import.meta.env.VITE_API_URL ?? ''

// English is the server's default, so only the other languages are asked for.
function inLanguage(path) {
  const lang = getLang()
  if (lang === 'en') return path
  return `${path}${path.includes('?') ? '&' : '?'}lang=${lang}`
}

export async function apiGet(path) {
  // Long enough to sit through a free-tier cold start.
  const res = await fetch(BASE + inLanguage(path), { signal: AbortSignal.timeout(60000) })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(body.error || res.statusText), { status: res.status })
  return body
}
