import { journeys, compare } from './route.js'

const cache = new Map()
async function load(file) {
  if (!cache.has(file)) {
    const response = await fetch('./data/' + file + '.json')
    if (!response.ok) throw Error('Schedule unavailable')
    cache.set(file, await response.json())
  }
  return cache.get(file)
}
onmessage = async ({ data: { a, b, windowId, limit, request } }) => {
  try {
    if (!['am', 'pm', 'sat'].includes(windowId) || ![0, 1, 2].includes(limit)) throw Error()
    const [stations, schedule] = await Promise.all([load('stations'), load(windowId)])
    if (![a, b].every((id) => stations[id]?.group === id)) throw Error()
    const routes = compare(
      journeys(stations, schedule, a, limit),
      journeys(stations, schedule, b, limit),
      schedule.start,
    )
    postMessage({ request, routes, start: schedule.start })
  } catch {
    postMessage({ request, error: true })
  }
}
