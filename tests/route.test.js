import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { journeys, rank, compare, parseLink } from '../src/route.js'

const toy = Object.fromEntries(
  [...'ABCDEFX'].map((group) => [group, { group, walk: { [group]: 90 } }]),
)
toy.B.walk.C = 120
toy.C.group = 'B'
toy.C.walk.B = 120
const run = (...pairs) => [
  'R',
  pairs.join('-'),
  'end',
  pairs.map(([id, t]) => [id, t, t, id + 'N']),
]
const schedule = {
  start: 86300,
  trips: [
    run(['A', 86310], ['B', 86400], ['E', 86500]),
    run(['C', 86519], ['D', 86560]),
    run(['C', 86520], ['D', 86600]),
    run(['D', 86690], ['F', 86700]),
    run(['B', 86401], ['F', 86410]),
    run(['A', 86299], ['D', 86350]),
  ],
}

// Enumerate every boarding/alighting pair, with no label pruning or round scan.
function exhaustive(origin, limit) {
  const answer = { [origin]: schedule.start }
  function explore(id, time, rides) {
    const group = toy[id].group
    answer[group] = Math.min(answer[group] ?? Infinity, time)
    if (rides > limit) return
    for (const [, , , path] of schedule.trips) {
      for (let i = 0; i < path.length; i++) {
        const [next, , depart] = path[i]
        const walk = rides ? toy[id].walk[next] : toy[next].group === origin ? 0 : undefined
        if (walk === undefined || time + walk > depart) continue
        for (const [to, arrive] of path.slice(i + 1)) explore(to, arrive, rides + 1)
      }
    }
  }
  explore(origin, schedule.start, 0)
  return answer
}

test('exhaustive directed graph including missed, exact and overnight connections', () => {
  for (const id of ['A', 'B', 'D', 'E', 'F', 'X'])
    for (const limit of [0, 1, 2]) {
      const actual = journeys(toy, schedule, id, limit)
      assert.deepEqual(
        Object.fromEntries([...actual].map(([k, v]) => [k, v.time])),
        exhaustive(id, limit),
      )
    }
  const paths = journeys(toy, schedule, 'A', 2)
  assert.equal(paths.get('D').time, 86600)
  assert.equal(paths.get('D').legs[1].walk, 120)
  assert.equal(paths.get('E').legs.length, 1)
  assert.equal(paths.get('F').time, 86700)
  assert(!paths.has('X'))
  assert(!journeys(toy, schedule, 'D', 2).has('A'))
  assert(!journeys(toy, schedule, 'A', 1).has('F'))
  assert.deepEqual(paths.get('A'), { time: 86300, legs: [] })
})

const read = (name) => JSON.parse(fs.readFileSync('data/' + name + '.json'))
const s = read('stations')
test('real presets, same origin, swap symmetry, all windows and limits', () => {
  for (const name of ['am', 'pm', 'sat']) {
    const w = read(name)
    for (const [a, b] of [
      ['122', 'L17'],
      ['A15', 'L17'],
      ['701', 'D26'],
      ['120', '420'],
      ['125', '125'],
    ]) {
      for (const limit of [0, 1, 2]) {
        const x = journeys(s, w, a, limit),
          y = journeys(s, w, b, limit)
        for (const objective of ['total', 'worst']) {
          const first = rank(compare(x, y, w.start), objective)
          const second = rank(compare(y, x, w.start), objective)
          assert.deepEqual(
            first.map((r) => r.id),
            second.map((r) => r.id),
          )
          if (limit === 2) assert(first.length >= 3)
          if (!first.length) continue
          assert.deepEqual(first[0].A, second[0].B)
          assert.deepEqual(first[0].B, second[0].A)
          if (a === b) assert.equal(first[0].total, 0)
          if (a === '122' && name === 'am' && limit === 2)
            assert.deepEqual(
              [first[0].id, first[0].a, first[0].b],
              objective === 'worst' ? ['L06', 1110, 1080] : ['L17', 2010, 0],
            )
          if (a === 'A15' && name === 'am' && limit === 2)
            assert.deepEqual(
              [first[0].id, first[0].a, first[0].b],
              objective === 'worst' ? ['635', 1320, 1260] : ['L17', 2370, 0],
            )
        }
      }
    }
  }
})
test('tie order uses the other metric, changes and station ID', () => {
  const rows = ['X', 'Y', 'Z', 'A'].map((id) => ({
    id,
    total: 100,
    worst: id === 'X' ? 60 : 55,
    transfers: id === 'A' ? 2 : 1,
  }))
  assert.deepEqual(
    rank(rows, 'total').map((r) => r.id),
    ['Y', 'Z', 'A', 'X'],
  )
})
test('links must identify exactly two canonical IDs and one replay', () => {
  assert.deepEqual(parseLink('#fall26/A15/L17/am', s), ['A15', 'L17', 'am'])
  for (const hash of [
    '#fall26/M08/125/am',
    '#fall26/ZZZ/125/am',
    '#x',
    '#fall26/125/125/am?x',
    '#fall26/125/125/%00',
  ])
    assert.equal(parseLink(hash, s), null)
})

test('the cost of fairness is the change in combined travel, regardless of traveler order', () => {
  for (const [window, a, b, fairId, fastId, extra, saved] of [
    ['am', '122', 'L17', 'L06', 'L17', 180, 900],
    ['am', 'A15', 'L17', '635', 'L17', 210, 1050],
    ['sat', '120', '420', '631', '229', 180, 420],
  ]) {
    const schedule = read(window)
    const x = journeys(s, schedule, a, 2)
    const y = journeys(s, schedule, b, 2)
    for (const [left, right] of [[x, y], [y, x]]) {
      const common = compare(left, right, schedule.start)
      const fair = rank(common, 'worst')[0]
      const fast = rank(common, 'total')[0]
      assert.deepEqual([fair.id, fast.id], [fairId, fastId])
      assert.equal(fair.total - fast.total, extra)
      assert.equal(fast.worst - fair.worst, saved)
      assert.equal(fair.a - fast.a + (fair.b - fast.b), extra)
    }
  }
})

test('a train visiting the origin twice can be boarded on the second visit', () => {
  const loop = {
    start: 600,
    trips: [run(['A', 580], ['B', 610], ['A', 630], ['D', 670])],
  }
  const routes = journeys(toy, loop, 'A', 0)
  assert(!routes.has('B'))
  assert.equal(routes.get('D').legs[0].board, 630)
  assert.deepEqual(routes.get('D').legs[0].path, ['A', 'D'])
  assert.equal(routes.get('A').time, 600)
})

test('Flushing and Canarsie have no common direct stop in the morning replay', () => {
  const w = read('am')
  const common = (max) =>
    compare(journeys(s, w, '701', max), journeys(s, w, 'L29', max), w.start)
  assert.deepEqual(common(0), [])
  assert.equal(rank(common(1), 'worst')[0].id, '635')
  assert.equal(rank(common(2), 'worst')[0].id, 'G29')
})
