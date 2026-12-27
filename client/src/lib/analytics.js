// Page addresses can hold where someone is, where they are going and what they searched for.
// Only the kind of page is counted, so the query and the stop are dropped.
export function withoutPlaces(event) {
  const { origin, pathname } = new URL(event.url)
  return { ...event, url: origin + pathname.replace(/^\/stop\/.*/, '/stop') }
}
