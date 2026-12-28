const shapes = {
  dice: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM8 8h.2M16 8h.2M8 16h.2M16 16h.2M12 12h.2',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.3',
  share: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  swap: 'M3 8h17l-4-4m5 12H4l4 4',
  change: 'M4 5h10q4 0 4 4v10m-4-4 4 4 4-4M10 19H6V9m4 4L6 9l-4 4',
  down: 'm6 9 6 6 6-6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  calendar: 'M4 5h16v16H4ZM8 3v4m8-4v4M4 10h16',
  external: 'M6 18 18 6H7m11 0v11',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  fit: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  balance: 'M4 6h16M12 4v16m-4 0h8M6 6l-4 9q4 4 8 0L6 6m12 0-4 9q4 4 8 0l-4-9',
  sum: 'M19 7V4H5l8 8-8 8h14v-3',
  close: 'M5 5l14 14M5 19 19 5',
  reset: 'M3 10a9 9 0 1 1 2 8M3 4v6h6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  star: 'm12 2 3 6.5 7 1-5 5 1.2 7-6.2-3.4-6.2 3.4L7 14.5l-5-5 7-1Z',
  train:
    'M5 15V6q0-3 3-3h8q3 0 3 3v9q0 3-3 3H8q-3 0-3-3ZM5 11h14M9 14h.1m5.9 0h.1M8 18l-3 3m11-3 3 3',
}
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(ns, 'path')
  path.setAttribute('d', shapes[name])
  svg.append(path)
  return svg
}
