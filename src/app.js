import { rank, changes, parseLink } from './route.js'
import { diagram } from './map.js'
import { icon } from './icons.js'

const $ = (selector) => document.querySelector(selector)
const el = (tag, text, cls) => {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  if (cls) node.className = cls
  return node
}
const button = (label, action, cls) => {
  const node = el('button', label, cls)
  node.onclick = action
  return node
}
const para = (text) => el('p', text)
const badge = (side) => el('span', side, 'badge ' + side)
const minutes = (s) => Number((s / 60).toFixed(2)).toString()
const duration = (s) => minutes(s) + ' min'
const time = (s) => {
  const pad = (n) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  return (
    (h % 12 || 12) +
    ':' +
    pad(Math.floor(s / 60) % 60) +
    (s % 60 ? ':' + pad(s % 60) : '') +
    (h % 24 < 12 ? ' AM' : ' PM')
  )
}
const presets = [
  ['122', 'L17', 'am', 'Upper West Side to Bushwick'],
  ['701', 'D26', 'pm', 'Queens to Brooklyn'],
  ['120', '420', 'sat', 'Uptown to Downtown'],
]
const modal = $('#modal'),
  content = $('#content')
function open(title, ...nodes) {
  $('#heading').textContent = title
  content.replaceChildren(...nodes)
  modal.showModal()
}
let timer
function notify(text) {
  clearTimeout(timer)
  $('#notice').textContent = text
  $('#notice').hidden = false
  timer = setTimeout(() => {
    $('#notice').hidden = true
  }, 5000)
}
for (const node of document.querySelectorAll('[data-icon]')) node.prepend(icon(node.dataset.icon))
$('#close').onclick = () => modal.close()
modal.onclick = (e) => {
  if (
    e.target === modal &&
    (e.clientX < modal.getBoundingClientRect().left ||
      e.clientX > modal.getBoundingClientRect().right ||
      e.clientY < modal.getBoundingClientRect().top ||
      e.clientY > modal.getBoundingClientRect().bottom)
  )
    modal.close()
}
function help() {
  open(
    'How it works',
    el('h3', 'What counts as halfway?'),
    para(
      'Minimize longer trip picks the station that gets the last traveler there soonest. Minimize total time adds both rides, even if one person stays put. Select any reachable dot to compare it with the winner.',
    ),
    el('h3', 'What does a fairer split cost?'),
    para(
      'On Tuesday at 8 AM, the trip from 79 St on the Upper West Side to Myrtle–Wyckoff Avs in Bushwick takes A 33.5 minutes. B is already there. Meeting at 1 Av takes A 18.5 minutes and B 18 minutes. A saves 15 minutes and B adds 18, so the pair spends 3 extra minutes in total.',
    ),
    el('h3', 'From platform to platform'),
    para(
      'Both people start ready to board at the same time, at any platform in their origin complex. The clock includes initial waits, rides, transfer minimums and connection waits. It stops at the first platform reached in the meeting complex. Allow extra time for street entry, exits and finding each other.',
    ),
    para(
      'The diagram connects scheduled stops. Reciprocal transfer links group complexes for entry and arrival. Changing trains requires a direct feed rule, even within a complex. The feed’s minimum can be zero. Staying aboard costs no change.',
    ),
    el('h3', 'What’s covered'),
    para(
      '423 NYC subway complexes, up to two transfers per person and three hours of travel. All times are local to New York. Ties use the other goal, then fewer combined changes, then station ID.',
    ),
    para(
      'This is an independent replay of regular MTA schedules, retrieved December 28, 2026. No live changes, buses, Staten Island Railway, accessibility filters or street walks. Background grids and parks are illustrative.',
    ),
    para($('#linkScope').textContent),
  )
}
$('#help').onclick = $('#assumptions').onclick = help

async function main() {
  const [stations, geography] = await Promise.all(
    ['stations', 'geography'].map(async (file) => (await fetch('./data/' + file + '.json')).json()),
  )
  const groups = Object.keys(stations).filter((k) => stations[k].group === k)
  const name = (id) => stations[id].name.replaceAll('-', '–')
  const info = Object.fromEntries(
    groups.map((id) => {
      const ids = Object.keys(stations).filter((k) => stations[k].group === id)
      const lines = [...new Set(ids.flatMap((k) => stations[k].lines))].sort()
      const borough = geography.places[id]
      return [
        id,
        {
          lines: lines.join(' '),
          borough,
          ids,
          search: [borough, ...lines, ...ids, ...ids.map(name)]
            .join(' ')
            .toLowerCase()
            .replaceAll('–', ' '),
        },
      ]
    }),
  )
  const initial = parseLink(location.hash, stations)
  let [a, b, windowId] = initial || presets[0]
  let limit = 2,
    goal = 'worst',
    routes, // undefined while loading or failed; [] is a completed search with no match
    start,
    request = 0,
    ordered = [],
    selected,
    keepStation
  const originName = (id) => a !== b && name(a) === name(b) ? name(id) + ' · ' + id : name(id)
  const canvas = $('#diagram')
  const mapLabel = canvas.getAttribute('aria-label')
  const map = diagram(canvas, stations, geography, name, choose)
  const worker = new Worker('./worker.js', { type: 'module' })
  if (location.hash && !initial) notify('Invalid trip link. Showing the original example.')
  const results = $('#results'),
    trips = $('#routes')
  const tripHash = () => '#fall26/' + [a, b, windowId].join('/')
  function updateLinkScope() {
    $('#linkScope').hidden = goal === 'worst' && limit === 2 && selected === ordered[0]
  }
  function clearRoutes() {
    routes = selected = undefined
    ordered = []
    $('#explore').disabled = true
    trips.replaceChildren()
    canvas.setAttribute('aria-label', 'Starting stations only. No routes to display.')
    map([a, b], undefined, [])
    updateGoal()
  }
  function refresh(preferred) {
    keepStation = preferred
    const [westSide, bushwick] = presets[0]
    const openingPair = (a === westSide && b === bushwick) || (a === bushwick && b === westSide)
    for (const [index, id] of [a, b].entries()) {
      const side = index ? 'B' : 'A'
      const node = $('#origin' + side)
      node.querySelector('strong').textContent =
        openingPair && id === westSide ? name(id) + ' · Upper West Side' : name(id)
      node.querySelector('small').textContent =
        info[id].borough + '  ·  ' + info[id].lines + '  ·  ' + id
    }
    $('#window').value = windowId
    $('#leave').textContent = $('#window').selectedOptions[0].textContent.split(' · ')[1]
    $('#date').textContent = windowId === 'sat' ? 'Sat, Dec 19, 2026' : 'Tue, Dec 15, 2026'
    $('#limit').value = limit
    $('#cap').textContent = $('#limit').selectedOptions[0].textContent
    history.replaceState(null, '', tripHash())
    // Never reuse an itinerary with new origins, departure or transfer settings.
    results.setAttribute('aria-busy', 'true')
    clearRoutes()
    results.replaceChildren(el('p', 'Comparing both trips on the subway timetable…', 'searching'))
    worker.postMessage({ request: ++request, a, b, windowId, limit })
  }
  const fail = () => {
    keepStation = undefined
    clearRoutes()
    results.removeAttribute('aria-busy')
    results.replaceChildren(
      para('The local schedule could not load.'),
      button('Try again', () => location.reload(), 'dark'),
    )
  }
  worker.onerror = fail
  worker.onmessage = ({ data }) => {
    if (request !== data.request) return
    if (data.error) return fail()
    routes = data.routes
    start = data.start
    results.removeAttribute('aria-busy')
    sort(keepStation)
  }
  function updateGoal() {
    updateLinkScope()
    for (const mode of ['worst', 'total']) $('#' + mode).setAttribute('aria-pressed', goal === mode)
  }
  function sort(preferred) {
    updateGoal()
    if (!routes) return
    ordered = rank(routes, goal)
    choose(ordered.find((row) => row.id === preferred)?.id ?? ordered[0]?.id)
  }
  function choose(id) {
    if (!routes) return
    selected = ordered.find((r) => r.id === id)
    updateLinkScope()
    if (selected) canvas.setAttribute('aria-label', mapLabel)
    map(
      [a, b],
      selected,
      ordered.map((r) => r.id),
    )
    results.replaceChildren()
    trips.replaceChildren()
    $('#explore').disabled = !selected
    if (!selected) {
      results.append(
        el('h2', 'No shared station'),
        para('These trains don’t reach a common stop within this transfer limit.'),
        button(
          'Allow two transfers',
          () => {
            limit = 2
            refresh()
          },
          'dark',
        ),
      )
      return
    }
    const win = ordered[0],
      r = selected
    const kicker = el('div', undefined, 'kicker')
    kicker.append(
      icon('star'),
      r === win ? 'Best meeting point' : 'Selected station · #' + (ordered.indexOf(r) + 1),
    )
    const title = el('h2', name(id))
    const sub = el('div', info[id].borough + '   ·   ' + info[id].lines + '   ·   ' + id, 'sub')
    results.append(kicker, title, sub)
    const bars = el('div', undefined, 'bars')
    for (const [side, origin, seconds] of [
      ['A', a, r.a],
      ['B', b, r.b],
    ]) {
      const row = el('div', undefined, 'barRow ' + side)
      const label = el('div', undefined, 'barLabel')
      const value = el('strong', minutes(seconds))
      value.append(el('small', ' min'))
      label.append(badge(side), el('bdi', originName(origin)), value)
      const track = el('div', undefined, 'track'),
        bar = el('div')
      bar.style.width = (100 * seconds) / (r.worst || 1) + '%'
      track.append(bar)
      row.append(label, track)
      bars.append(row)
    }
    results.append(bars)
    const metrics = el('div', undefined, 'metrics')
    metrics.append(
      el('strong', duration(r.total) + ' total'),
      el('span', '·'),
      el('strong', duration(r.gap) + ' apart'),
    )
    results.append(metrics)
    const fair = rank(routes, 'worst')[0],
      fast = rank(routes, 'total')[0]
    const note = el('div', undefined, 'note')
    function split(row) {
      const station = name(row.id) + (name(fair.id) === name(fast.id) ? ' (' + row.id + ')' : '')
      return station + ' takes ' + duration(row.a) + ' for A and ' + duration(row.b) + ' for B.'
    }
    if (r !== win) {
      const metric = goal === 'worst' ? 'longer trip' : 'combined time'
      const extra = r[goal] - win[goal]
      note.append(
        extra
          ? 'The ' +
              metric +
              ' is ' +
              duration(extra) +
              ' longer here than at ' +
              name(win.id) +
              '.'
          : 'Tied on ' + metric + '. ' + name(win.id) + ' wins the tiebreak.',
      )
    } else if (a === b) {
      note.append('You’re both at ' + name(a) + ' already. Neither of you needs a train.')
    } else if (fair.id === fast.id) {
      note.append('Both goals pick this station. No extra travel time is needed to minimize the longer trip.')
    } else {
      note.append(el('strong', 'The trade-off'), ' ' + split(fair) + ' ' + split(fast))
    }
    results.append(note)
    const header = el('div', undefined, 'rankhead')
    header.append(
      el('h3', 'Top meeting points'),
      el('span', 'A · min', 'A'),
      el('span', 'B · min', 'B'),
    )
    results.append(header)
    for (const [index, item] of ordered.slice(0, 3).entries()) {
      const row = button(
        undefined,
        () => {
          choose(item.id)
          results.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true })
        },
        'rank',
      )
      row.setAttribute('aria-pressed', item.id === id)
      row.append(
        el('span', index + 1, 'number'),
        el('span', name(item.id), 'stationName'),
        el('span', minutes(item.a), 'A'),
        el('span', minutes(item.b), 'B'),
        icon('arrow'),
      )
      results.append(row)
    }
    for (const [side, origin] of [
      ['A', a],
      ['B', b],
    ]) {
      const route = r[side],
        count = changes(route)
      const section = el('article', undefined, side)
      const head = el('div', undefined, 'routeHead')
      head.append(badge(side), el('h3', originName(origin)), el('strong', duration(route.time - start)))
      const summary = el(
        'div',
        count === 0
          ? route.legs.length
            ? 'Direct'
            : 'Already here'
          : count + ' transfer' + (count > 1 ? 's' : ''),
        'summary',
      )
      section.append(head, summary)
      let prev = start
      for (const leg of route.legs) {
        if (prev !== start || leg !== route.legs[0])
          section.append(para('Transfer walk · ' + duration(leg.walk) + ' to ' + name(leg.path[0])))
        const wait = leg.board - prev - leg.walk
        section.append(para('Wait ' + duration(wait)))
        const line = el('div', undefined, 'ride')
        line.append(
          icon('train'),
          el('strong', leg.line + ' train'),
          el('span', 'toward ' + leg.toward),
        )
        section.append(
          line,
          para('Board ' + time(leg.board) + ' · ' + name(leg.path[0])),
          para('Arrive ' + time(leg.arrive) + ' · ' + name(leg.path.at(-1))),
        )
        prev = leg.arrive
      }
      if (!route.legs.length)
        section.append(para('At the meeting station from ' + time(start) + '.'))
      trips.append(section)
    }
    // Compare the time optimum with the station nearest the geographic midpoint.
    const midLat = (stations[a].lat + stations[b].lat) / 2
    const midLon = (stations[a].lon + stations[b].lon) / 2
    const distance = (k) =>
      Math.hypot(
        stations[k].lat - midLat,
        (stations[k].lon - midLon) * Math.cos((midLat * Math.PI) / 180),
      )
    const center = groups.reduce((x, y) => (distance(y) < distance(x) ? y : x))
    const midpoint = ordered.find((item) => item.id === center)
    const why = el('aside')
    why.append(el('h3', 'What about the geographic midpoint?'))
    const intro = name(center) + ' is closest to the point halfway between the two starts. '
    if (a === b) why.append(para('Your two starting points coincide at ' + name(a) + '.'))
    else if (!midpoint)
      why.append(para(intro + 'It’s out of reach for at least one traveler with these settings.'))
    else if (midpoint === win)
      why.append(para(intro + 'It also wins on travel time for this goal.'))
    else {
      const metric = goal === 'worst' ? 'longer trip' : 'combined travel time'
      why.append(
        para(
          intro +
            'The ' +
            metric +
            ' there is ' +
            duration(midpoint[goal]) +
            ', compared with ' +
            duration(win[goal]) +
            ' at ' +
            name(win.id) +
            '.',
        ),
      )
      const other = r === midpoint ? win : midpoint
      const inspect = button('Show ' + name(other.id), () => {
        choose(other.id)
        $('#' + goal).focus({ preventScroll: true })
        $('.workspace').scrollIntoView({ block: 'start' })
      })
      inspect.append(icon('arrow'))
      why.append(inspect)
    }
    if (fair.id !== fast.id) {
      const saved = fair.a < fast.a ? 'A' : 'B'
      const added = saved === 'A' ? 'B' : 'A'
      const delta = (side) => duration(Math.abs(fair[side.toLowerCase()] - fast[side.toLowerCase()]))
      const cost = el('section')
      cost.append(
        el('h3', 'What does the fairer split cost?'),
        para(
          'Meeting at ' + name(fair.id) + ' instead of ' + name(fast.id) + ' saves ' +
          saved + ' ' + delta(saved) + ' and adds ' + delta(added) + ' for ' + added +
          '. Together you travel ' + duration(fair.total - fast.total) + ' more.',
        ),
      )
      why.append(cost)
    }
    trips.append(why)
  }
  function search(side) {
    const picking = side === 'meeting'
    const input = el('input')
    input.type = 'search'
    input.placeholder = 'Station, borough, line or ID'
    input.setAttribute('aria-label', input.placeholder)
    input.autocomplete = 'off'
    const list = el('div', undefined, 'list')
    const pool = picking
      ? ordered.map((r) => r.id)
      : groups.slice().sort((x, y) => name(x).localeCompare(name(y)))
    const count = el('p', undefined, 'count')
    count.setAttribute('role', 'status')
    function filter() {
      const query = input.value.toLowerCase().trim().replace(/[-–]/g, ' ').split(/\s+/)
      const matches = pool.filter((id) => query.every((word) => info[id].search.includes(word)))
      matches.sort((x, y) => score(y) - score(x))
      function score(id) {
        if (!input.value) return 0
        const term = input.value.trim().toLowerCase()
        return info[id].ids.some((k) => k.toLowerCase() === term)
          ? 3
          : name(id).toLowerCase().startsWith(term)
            ? 2
            : 0
      }
      count.textContent =
        matches.length + ' of ' + pool.length + (picking ? ' shared stations' : ' subway complexes')
      list.replaceChildren()
      for (const id of matches) {
        const row = button(
          undefined,
          () => {
            modal.close()
            if (picking) choose(id)
            else {
              if (side === 'A') a = id
              else b = id
              refresh()
            }
          },
          'choice',
        )
        const aliases = info[id].ids.filter((k) => name(k) !== name(id)).map(name)
        row.append(
          el('strong', [name(id), ...new Set(aliases)].join(' / ')),
          el('small', info[id].borough + ' · ' + info[id].lines + ' · ' + info[id].ids.join(' / ')),
        )
        list.append(row)
      }
      list.scrollTop = 0
    }
    input.oninput = filter
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        list.firstElementChild?.click()
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        list.firstElementChild?.focus()
      }
    }
    list.onkeydown = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const next =
          e.key === 'ArrowDown'
            ? e.target.nextElementSibling
            : e.target.previousElementSibling || input
        next?.focus()
      }
    }
    filter()
    open(picking ? 'Explore meeting stations' : 'Starting station · ' + side, input, count, list)
    input.focus()
  }
  $('#originA').onclick = () => search('A')
  $('#originB').onclick = () => search('B')
  $('#explore').onclick = () => search('meeting')
  $('#swap').onclick = () => {
    ;[a, b] = [b, a]
    refresh(selected?.id ?? keepStation)
  }
  $('#window').onchange = (e) => {
    windowId = e.target.value
    refresh()
  }
  $('#limit').onchange = (e) => {
    limit = Number(e.target.value)
    refresh()
  }
  for (const mode of ['total', 'worst'])
    $('#' + mode).onclick = () => {
      goal = mode
      keepStation = undefined
      sort()
    }
  function restart(preset) {
    ;[a, b, windowId] = preset
    goal = 'worst'
    limit = 2
    refresh()
  }
  $('#reset').onclick = () => {
    restart(presets[0])
    notify('Original example restored.')
  }
  $('#examples').onclick = () =>
    open(
      'Try a trip',
      ...presets.map((preset, i) => {
        const [x, y, key, title] = preset
        const row = button(
          undefined,
          () => {
            modal.close()
            restart(preset)
          },
          'choice',
        )
        row.append(
          el('strong', title + (i === 0 ? ' · Original' : '')),
          el('small', name(x) + ' to ' + name(y)),
          el('small', $('#window option[value="' + key + '"]').textContent),
        )
        return row
      }),
    )
  const share = $('#share')
  share.onclick = async () => {
    if (share.hasAttribute('aria-disabled')) return
    const link = location.href.split(/[?#]/)[0] + tripHash()
    const revision = request
    const focus = document.activeElement
    share.setAttribute('aria-disabled', 'true')
    $('#notice').hidden = true
    try {
      await navigator.clipboard.writeText(link)
      notify(revision === request
        ? 'Link copied with starting stations and departure replay.'
        : 'Link copied for the earlier trip.')
    } catch {
      if (revision !== request || modal.open || document.activeElement !== focus) {
        notify('Link not copied. Try Copy link again.')
        return
      }
      const field = el('input')
      field.readOnly = true
      field.value = link
      field.setAttribute('aria-label', 'Trip link')
      open('Copy link manually', para('Automatic copying failed. Copy the selected link below.'), field)
      field.select()
    } finally {
      share.removeAttribute('aria-disabled')
    }
  }
  addEventListener('hashchange', () => {
    if (modal.open && content.querySelector('.list')) modal.close()
    const value = parseLink(location.hash, stations)
    if (!value) notify('Invalid trip link. Showing the original example.')
    restart(value || presets[0])
  })
  refresh()
}
main().catch(() => {
  $('#results').textContent = 'Could not read local data. Reload from the project server.'
})
