// Local equirectangular projection. Longitude is widened slightly for label room.
const ink = '#172133',
  blue = '#2355e5',
  red = '#df4326',
  gold = '#ffdb4d'
const parks = [
  [
    [-73.9819, 40.768],
    [-73.958, 40.8007],
    [-73.9493, 40.7968],
    [-73.973, 40.7645],
  ],
  [
    [-73.972, 40.672],
    [-73.963, 40.66],
    [-73.964, 40.653],
    [-73.974, 40.651],
    [-73.981, 40.661],
  ],
  [
    [-73.904, 40.796],
    [-73.934, 40.8],
    [-73.928, 40.786],
    [-73.92, 40.792],
  ],
  [
    [-73.853, 40.754],
    [-73.84, 40.758],
    [-73.828, 40.739],
    [-73.841, 40.733],
  ],
  [
    [-73.923, 40.842],
    [-73.926, 40.85],
    [-73.937, 40.846],
    [-73.936, 40.84],
  ],
  [
    [-73.892, 40.696],
    [-73.875, 40.695],
    [-73.855, 40.706],
    [-73.865, 40.71],
    [-73.89, 40.704],
  ],
  [
    [-73.958, 40.65],
    [-73.99, 40.66],
    [-74.003, 40.647],
    [-73.992, 40.64],
    [-73.975, 40.645],
  ],
  [
    [-73.902, 40.883],
    [-73.899, 40.904],
    [-73.872, 40.901],
    [-73.871, 40.886],
  ],
  [
    [-73.888, 40.734],
    [-73.87, 40.738],
    [-73.869, 40.731],
    [-73.885, 40.726],
  ],
]
const mainland = [
  [-74.5, 41.2],
  [-73.91, 41.2],
  [-73.919, 40.892],
  [-73.948, 40.849],
  [-73.96, 40.824],
  [-73.987, 40.794],
  [-74.011, 40.769],
  [-74.023, 40.754],
  [-74.028, 40.744],
  [-74.031, 40.736],
  [-74.031, 40.719],
  [-74.034, 40.71],
  [-74.045, 40.709],
  [-74.05, 40.698],
  [-74.078, 40.666],
  [-74.12, 40.65],
  [-74.5, 40.65],
]
const labels = [
  ['MANHATTAN', -73.971, 40.763, -54],
  ['QUEENS', -73.897, 40.749, 0],
  ['BROOKLYN', -73.978, 40.688, 0],
  ['THE BRONX', -73.886, 40.853, 0],
  ['NEW JERSEY', -74.052, 40.776, 0],
  ['Hudson River', -73.997, 40.773, -55],
  ['East River', -73.965, 40.733, -57],
  ['Central Park', -73.965, 40.783, -54],
  ['Harlem', -73.937, 40.806, 0],
  ['Astoria', -73.919, 40.766, 0],
  ['Long Island City', -73.939, 40.744, 0],
  ['Williamsburg', -73.951, 40.705, 0],
  ['Bushwick', -73.919, 40.692, 0],
  ['Lower Manhattan', -74.006, 40.711, 0],
  ['Flushing', -73.825, 40.765, 0],
  ['Park Slope', -73.983, 40.673, 0],
  ['Jamaica', -73.799, 40.704, 0],
  ['Coney Island', -73.978, 40.582, 0],
]
export function diagram(canvas, stations, geography, name, select) {
  const ctx = canvas.getContext('2d')
  const hover = document.querySelector('#hover')
  let width,
    height,
    route,
    origins = [],
    options = [],
    points = [],
    tags = [],
    zoom = 1,
    pan = [0, 0],
    drag
  let center,
    scale,
    labelBounds = []
  const project = ([x, y]) => [
    (x - center[0]) * scale * 0.93 + width / 2 + pan[0],
    (center[1] - y) * scale + height / 2 + pan[1],
  ]
  const location = (id) => [stations[id].lon, stations[id].lat]
  const point = (id) => project(location(id))
  function poly(coords, fill, line, size = 1) {
    ctx.beginPath()
    for (const [x, y] of coords) ctx.lineTo(x, y)
    if (fill) {
      ctx.closePath()
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (line) {
      ctx.strokeStyle = line
      ctx.lineWidth = size
      ctx.stroke()
    }
  }
  function circle([x, y], r, fill, stroke, size = 1) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = fill
    ctx.fill()
    if (stroke) {
      ctx.lineWidth = size
      ctx.strokeStyle = stroke
      ctx.stroke()
    }
  }
  function backdrop() {
    ctx.fillStyle = '#bcdde8'
    ctx.fillRect(0, 0, width, height)
    for (const [area, rings] of Object.entries({ ...geography.land, Mainland: [mainland] })) {
      ctx.save()
      ctx.beginPath()
      for (const ring of rings) {
        ring.forEach((p, i) => (i ? ctx.lineTo(...project(p)) : ctx.moveTo(...project(p))))
        ctx.closePath()
      }
      ctx.fillStyle = area === 'Mainland' ? '#e3e6df' : '#f1f0e9'
      ctx.fill()
      ctx.clip()
      ctx.save()
      const angle =
        (({ Manhattan: 30, Queens: 12, Brooklyn: 27, Bronx: -12, Mainland: 15 }[area] || 0) *
          Math.PI) /
        180
      ctx.translate(...project([-73.98, 40.76]))
      ctx.rotate(angle)
      const reach = Math.hypot(width, height) + Math.hypot(...project([-73.98, 40.76]))
      const spacing = Math.min(21, Math.max(6, scale * 0.00145))
      for (let k = 0; k < 2; k++) {
        const step = spacing * (k ? 1 : 2.4)
        for (let i = -Math.ceil(reach / step); i < reach / step; i++) {
          poly(
            [
              [i * step, -reach],
              [i * step, reach],
            ],
            null,
            '#ffffffbf',
            i % 6 === 0 ? 1.6 : 0.65,
          )
        }
        ctx.rotate(Math.PI / 2)
      }
      ctx.restore()
      for (const park of parks) poly(park.map(project), '#cbdcc2')
      ctx.restore()
    }
    labelBounds = []
    for (const [text, x, y, rotation] of labels) {
      const [a, b] = project([x, y]),
        big = text === text.toUpperCase()
      if (text === 'Lower Manhattan' && scale < 3200) continue
      const margin = rotation ? 28 : text.length * 4.9
      if (
        a < margin ||
        a > width - margin ||
        b < 15 ||
        b > height - 15 ||
        (!big && (scale < 2700 || width < 420))
      )
        continue
      ctx.save()
      ctx.translate(a, b)
      ctx.rotate((rotation * Math.PI) / 180)
      ctx.font = big ? '750 12px DM' : '550 11px DM'
      ctx.letterSpacing = big ? '2.1px' : '0px'
      ctx.fillStyle = text.includes('River') ? '#477889' : big ? '#657175' : '#626f70'
      ctx.lineWidth = 3
      ctx.strokeStyle = text.includes('River') ? '#bcdde8' : '#f1f0e9'
      if (text !== 'Central Park') ctx.strokeText(text, 0, 0)
      ctx.fillText(text, 0, 0)
      labelBounds.push([a, b, (rotation * Math.PI) / 180, ctx.measureText(text).width / 2 + 2])
      ctx.restore()
    }
  }
  function paint() {
    if (!origins.length || !canvas.clientWidth) return
    width = canvas.clientWidth
    height = canvas.clientHeight
    const ratio = Math.min(devicePixelRatio, 2)
    canvas.width = width * ratio
    canvas.height = height * ratio
    ctx.scale(ratio, ratio)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = ctx.lineCap = 'round'
    const paths = ['A', 'B'].map((side, i) => [
      origins[i],
      ...(route?.[side].legs.flatMap((l) => l.path) || []),
      ...(route ? [route.id] : []),
    ])
    const coords = paths.flat().map(location)
    const xs = coords.map((p) => p[0]),
      ys = coords.map((p) => p[1])
    const left = Math.min(...xs),
      right = Math.max(...xs),
      top = Math.max(...ys),
      bottom = Math.min(...ys)
    center = [(left + right) / 2, (bottom + top) / 2]
    scale =
      zoom *
      Math.min(
        (width - 116) / Math.max(0.025, (right - left) * 0.93),
        (height - (height < 380 ? 114 : 152)) / Math.max(0.025, top - bottom),
      )
    backdrop()
    points = options
      .map((id) => ({ id, xy: point(id) }))
      .filter(({ xy: [x, y] }) => x >= 0 && x <= width && y >= 0 && y <= height)
    for (const { xy } of points) {
      const behind = labelBounds.some(([a, b, angle, w]) => {
        const x = xy[0] - a,
          y = xy[1] - b
        return (
          Math.abs(x * Math.cos(angle) + y * Math.sin(angle)) < w &&
          Math.abs(y * Math.cos(angle) - x * Math.sin(angle)) < 8
        )
      })
      if (!behind) circle(xy, width < 500 ? 1.45 : 2, '#fff', '#9ba9ac', 1)
    }
    const compact = width < 500 || height < 380
    if (route) {
      paths.forEach((path) => poly(path.map(point), null, 'white', compact ? 8 : 11))
      paths.forEach((path, i) => {
        const color = i ? red : blue
        poly(path.map(point), null, color, compact ? 4 : 6)
        for (const id of path.slice(1, -1))
          circle(point(id), compact ? 2.6 : 3.8, 'white', color, compact ? 1.6 : 2.3)
      })
    }
    // Reserve space for controls, then choose the least obstructed label position.
    tags = []
    const occupied = ['.zoom', '#explore'].map((selector) => {
      const node = document.querySelector(selector)
      return [
        node.offsetLeft + node.offsetWidth / 2,
        node.offsetTop + node.offsetHeight / 2,
        node.offsetWidth,
        node.offsetHeight,
      ]
    })
    const samples = []
    for (const path of paths) {
      for (let i = 1; i < path.length; i++) {
        const [a, b] = point(path[i - 1]),
          [c, d] = point(path[i])
        const n = Math.ceil(Math.hypot(c - a, d - b) / 5)
        for (let j = 0; j < n; j++) samples.push([a + ((c - a) * j) / n, b + ((d - b) * j) / n])
      }
    }
    function tag(id, letter, fill) {
      const [x, y] = point(id),
        target = !letter
      if (x < 0 || x > width || y < 0 || y > height) return
      const size = compact ? 12 : 14
      ctx.font = '800 ' + size + 'px DM'
      const sameName = origins[0] !== origins[1] && name(origins[0]) === name(origins[1])
      const label = name(id) + (sameName && origins.includes(id) ? ' · ' + id : '')
      const h = compact ? 31 : 38,
        w = Math.min(ctx.measureText(label).width + (target ? 26 : 44), width - 20)
      const gap = target ? 24 : 15
      const dy = h / 2 + gap,
        dx = w / 2 + gap
      const vertical = y > height * 0.58 && !target ? 1 : -1
      const candidates = [
        [0, vertical * dy],
        [0, -vertical * dy],
        [dx, 0],
        [-dx, 0],
        [w * 0.45, dy],
        [-w * 0.45, dy],
        [w * 0.45, -dy],
        [-w * 0.45, -dy],
      ]
      const placements = candidates.map(([u, v], order) => {
        const tx = Math.max(w / 2 + 6, Math.min(width - 6 - w / 2, x + u))
        const ty = Math.max(h / 2 + 6, Math.min(height - 6 - h / 2, y + v))
        const clashes = occupied.filter(
          ([a, b, c, d]) =>
            Math.abs(tx - a) < (w + c) / 2 + 4 && Math.abs(ty - b) < (h + d) / 2 + 4,
        )
        const obscured = samples.filter(
          ([a, b]) => Math.abs(tx - a) < w / 2 + 4 && Math.abs(ty - b) < h / 2 + 4,
        )
        const coversMarker = Math.abs(tx - x) < w / 2 + 10 && Math.abs(ty - y) < h / 2 + 10
        return {
          tx,
          ty,
          cost: order + 1000 * clashes.length + 10 * obscured.length + 500 * Number(coversMarker),
        }
      })
      const { tx, ty } = placements.sort((a, b) => a.cost - b.cost)[0]
      occupied.push([tx, ty, w, h])
      tags.push({ id, tx, ty, w, h })
      ctx.save()
      ctx.shadowColor = '#14293638'
      ctx.shadowOffsetY = 2
      ctx.shadowBlur = 6
      ctx.fillStyle = target ? ink : 'white'
      ctx.beginPath()
      ctx.roundRect(tx - w / 2, ty - h / 2, w, h, 8)
      ctx.fill()
      ctx.restore()
      ctx.fillStyle = target ? 'white' : ink
      ctx.fillText(label, tx + (target ? 0 : 12), ty + 1, w - (target ? 16 : 40))
      if (letter) {
        const badge = [tx - w / 2 + 17, ty]
        circle(badge, 10, fill)
        ctx.fillStyle = 'white'
        ctx.font = '850 12px DM'
        ctx.fillText(letter, badge[0], ty + 0.6)
        circle([x, y], compact ? 6 : 8, fill, 'white', 3)
      } else {
        circle([x, y], compact ? 12 : 16, gold, ink, 3)
        const star = Array.from({ length: 10 }, (_, i) => {
          const r = (i % 2 ? 0.47 : 1) * (compact ? 8 : 10),
            a = (i * Math.PI) / 5
          return [x + r * Math.sin(a), y - r * Math.cos(a)]
        })
        poly(star, ink)
      }
    }
    if (route) tag(route.id)
    origins.forEach((id, i) => {
      if (id !== route?.id && (!i || origins[0] !== id)) tag(id, i ? 'B' : 'A', i ? red : blue)
    })
  }
  function closest(x, y) {
    // A label covers other dots. Only select the labeled complex if both can reach it.
    const tag = tags.findLast((t) => Math.abs(x - t.tx) <= t.w / 2 && Math.abs(y - t.ty) <= t.h / 2)
    if (tag) return options.includes(tag.id) ? tag.id : undefined
    let hit,
      d = 14
    for (const {
      id,
      xy: [a, b],
    } of points) {
      const distance = Math.hypot(x - a, y - b)
      if (distance < d) {
        hit = id
        d = distance
      }
    }
    return hit
  }
  function panTo(x, y) {
    const bound = Math.max(width, height) * zoom
    pan = [x, y].map((v) => Math.min(bound, Math.max(-bound, v)))
    paint()
  }
  canvas.onkeydown = (e) => {
    const shift = {
      ArrowUp: [0, 40],
      ArrowDown: [0, -40],
      ArrowLeft: [40, 0],
      ArrowRight: [-40, 0],
    }[e.key]
    if (shift) {
      e.preventDefault()
      panTo(pan[0] + shift[0], pan[1] + shift[1])
    }
    if (e.key === 'Home') {
      e.preventDefault()
      fit()
    }
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = [e.clientX, e.clientY, ...pan]
    hover.hidden = true
  }
  canvas.onpointermove = (e) => {
    if (drag) {
      panTo(drag[2] + e.clientX - drag[0], drag[3] + e.clientY - drag[1])
      return
    }
    const id = closest(e.offsetX, e.offsetY)
    canvas.style.cursor = id ? 'pointer' : 'grab'
    hover.hidden = !id
    if (id) {
      hover.textContent = name(id) + ' · ' + id
      hover.style.left = Math.max(6, Math.min(width - hover.offsetWidth - 6, e.offsetX + 10)) + 'px'
      hover.style.top = Math.max(6, e.offsetY - 38) + 'px'
    }
  }
  canvas.onpointerup = (e) => {
    if (drag && Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) < 5) {
      const id = closest(e.offsetX, e.offsetY)
      if (id) select(id)
    }
    drag = null
  }
  canvas.onpointercancel = () => {
    drag = null
  }
  canvas.onpointerleave = () => {
    hover.hidden = true
  }
  function adjust(factor) {
    const next = Math.min(6, Math.max(0.5, zoom * factor))
    pan = pan.map((v) => (v * next) / zoom)
    zoom = next
    paint()
  }
  document.querySelector('#in').onclick = () => adjust(1.4)
  document.querySelector('#out').onclick = () => adjust(1 / 1.4)
  const fit = () => {
    zoom = 1
    pan = [0, 0]
    hover.hidden = true
    paint()
  }
  document.querySelector('#fit').onclick = fit
  new ResizeObserver(paint).observe(canvas)
  document.fonts.ready.then(paint)
  return (pair, selection, ids) => {
    origins = pair
    route = selection
    options = ids
    fit()
  }
}
