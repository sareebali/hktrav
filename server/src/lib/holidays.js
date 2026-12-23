const FEED = 'https://www.1823.gov.hk/common/ical/en.json'

// Hong Kong public holidays as "YYYY-MM-DD", from the government's calendar.
export async function readHolidays() {
  const res = await fetch(FEED, { signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`holidays ${res.status}`)
  // The file starts with a byte order mark.
  const { vcalendar } = JSON.parse((await res.text()).replace(/^\uFEFF/, ''))
  return new Set(
    vcalendar[0].vevent.map(({ dtstart }) =>
      dtstart[0].replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3'),
    ),
  )
}
