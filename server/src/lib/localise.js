import { named } from './lang.js'

// The planner keeps English names; other languages are looked up for just the stops and
// routes in the journeys it found.
export async function localise(db, found, lang) {
  if (lang === 'en' || !found.journeys.length) return found
  const legs = found.journeys.flatMap((j) => j.legs)
  const stopIds = [...new Set(legs.flatMap((l) => [l.board, l.alight]).map((s) => `${s.stopId}`))]
  const [stops] = await db.query(
    `SELECT co, stop_id AS stopId, ${named(lang, 'name')} AS name FROM stops WHERE stop_id IN (?)`,
    [stopIds],
  )
  const [routes] = await db.query(
    `SELECT co, route, bound, service_type AS serviceType, ${named(lang, 'dest')} AS destination
     FROM routes WHERE (co, route, bound, service_type) IN (?)`,
    [legs.map((l) => [l.co, l.route, l.bound, l.serviceType])],
  )
  const nameAt = new Map(stops.map((s) => [`${s.co}|${s.stopId}`, s.name]))
  const destination = new Map(
    routes.map((r) => [`${r.co}|${r.route}|${r.bound}|${r.serviceType}`, r.destination]),
  )

  const copy = structuredClone(found)
  for (const journey of copy.journeys) {
    const renamed = new Map()
    for (const l of journey.legs) {
      l.destination =
        destination.get(`${l.co}|${l.route}|${l.bound}|${l.serviceType}`) ?? l.destination
      for (const s of [l.board, l.alight]) {
        const name = nameAt.get(`${l.co}|${s.stopId}`)
        if (name) {
          renamed.set(s.name, name)
          s.name = name
        }
      }
    }
    // Walk steps carry the names of the stops they meet, as plain text.
    for (const step of journey.steps) {
      if (step.type !== 'walk') continue
      for (const end of [step.from, step.to]) end.name = renamed.get(end.name) ?? end.name
    }
  }
  return copy
}
