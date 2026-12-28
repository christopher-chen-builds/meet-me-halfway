// One round per boarding. A label in ready records a single permitted walk
// from the preceding round. No transitive closure across a complex.
export function journeys(stations, schedule, origin, limit) {
  const { start, trips } = schedule
  const best = new Map([[origin, { time: start, legs: [] }]])
  let ready = new Map()
  for (const [id, station] of Object.entries(stations)) {
    if (station.group === origin) ready.set(id, { time: start, legs: [], walk: 0 })
  }
  for (let round = 0; round <= limit && ready.size; round++) {
    const arrivals = new Map()
    for (const [line, trip, toward, stops] of trips) {
      let boarding = -1,
        from
      for (let i = 0; i < stops.length; i++) {
        const [id, arrival, departure] = stops[i]
        if (boarding < 0) {
          const label = ready.get(id)
          if (label && label.time <= departure) {
            boarding = i
            from = label
          }
        } else if (!arrivals.has(id) || arrivals.get(id).time > arrival) {
          const leg = {
            line,
            trip,
            toward,
            walk: from.walk,
            board: stops[boarding][2],
            arrive: arrival,
            path: stops.slice(boarding, i + 1).map((s) => s[0]),
            on: stops[boarding][3],
            off: stops[i][3],
          }
          arrivals.set(id, { time: arrival, legs: [...from.legs, leg] })
        }
      }
    }
    ready = new Map()
    for (const [id, label] of arrivals) {
      const { group, walk } = stations[id]
      if (!best.has(group) || best.get(group).time > label.time) best.set(group, label)
      for (const [dest, seconds] of Object.entries(walk)) {
        const time = label.time + seconds
        if (!ready.has(dest) || time < ready.get(dest).time) {
          ready.set(dest, { time, legs: label.legs, walk: seconds })
        }
      }
    }
  }
  return best
}

export const changes = (route) => Math.max(0, route.legs.length - 1)
export function compare(left, right, start) {
  const common = []
  for (const [id, A] of left) {
    const B = right.get(id)
    if (!B) continue
    const a = A.time - start,
      b = B.time - start
    common.push({
      id,
      A,
      B,
      a,
      b,
      total: a + b,
      worst: Math.max(a, b),
      gap: Math.abs(a - b),
      transfers: changes(A) + changes(B),
    })
  }
  return common
}

export function rank(common, objective) {
  const other = objective === 'worst' ? 'total' : 'worst'
  return [...common].sort(
    (a, b) =>
      a[objective] - b[objective] ||
      a[other] - b[other] ||
      a.transfers - b.transfers ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )
}

export function parseLink(hash, stations) {
  const match = /^#fall26\/([A-Z0-9]{3})\/([A-Z0-9]{3})\/(am|pm|sat)$/.exec(hash)
  if (!match || ![match[1], match[2]].every((id) => stations[id]?.group === id)) return null
  return match.slice(1)
}
