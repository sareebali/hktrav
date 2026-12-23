import { Router } from 'express'
import { XMLParser } from 'fast-xml-parser'
import { langOf } from '../lib/lang.js'

const router = Router()
export default router

// The feed has a page for each language; the Chinese ones put their text in the Chin fields.
const FEED = (lang) => `https://resource.data.one.gov.hk/td/${lang}/specialtrafficnews.xml`
const TTL = 5 * 60 * 1000
// After a failed refresh the old notices are served and the feed is left alone this long.
const BACKOFF = 60 * 1000
const parser = new XMLParser({ parseTagValue: false })
const cache = {}

// The feed escapes some punctuation twice, leaving codes in the parsed text.
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const unescape = (text) =>
  text.replace(/&(#\d+|[a-z]+);/g, (code, name) =>
    name[0] === '#' ? String.fromCodePoint(Number(name.slice(1))) : (NAMED[name] ?? code),
  )

// "2026/12/16 下午 10:59:08", Hong Kong time.
function isoTime(text) {
  const [, y, mo, d, half, h, mi, s] = text.match(
    /(\d+)\/(\d+)\/(\d+)\s+(上午|下午)\s+(\d+):(\d+):(\d+)/,
  )
  const hour = (Number(h) % 12) + (half === '下午' ? 12 : 0)
  const two = (n) => String(n).padStart(2, '0')
  return `${y}-${two(mo)}-${two(d)}T${two(hour)}:${mi}:${s}+08:00`
}

async function readFeed(lang) {
  const res = await fetch(FEED(lang), { signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`traffic news ${res.status}`)
  const messages = [parser.parse(await res.text()).body.message ?? []].flat()
  const [short, long] = lang === 'en' ? ['EngShort', 'EngText'] : ['ChinShort', 'ChinText']
  return messages
    .map((m) => ({
      id: m.msgID,
      title: unescape(m[short] || m[long] || m.EngShort || m.EngText)
        .trim()
        .split('\n')[0]
        .trim(),
      body: unescape(m[long] || m[short] || m.EngText || m.EngShort).trim(),
      time: isoTime(m.ReferenceDate),
    }))
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time))
}

router.get('/', async (req, res) => {
  const lang = langOf(req)
  const hit = cache[lang]
  if (!hit || Date.now() - hit.at >= TTL) {
    try {
      cache[lang] = { at: Date.now(), notices: await readFeed(lang) }
    } catch (err) {
      console.error(err)
      if (!hit) return res.status(502).json({ error: 'Notices unavailable' })
      cache[lang] = { ...hit, at: Date.now() - TTL + BACKOFF }
    }
  }
  res.json(cache[lang].notices)
})
