// Run against the static output under a project subdirectory on a loopback port.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { extname } from 'node:path'
import { chromium } from 'playwright'
import axe from 'axe-core'

const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
}
const server = createServer(async (req, res) => {
  try {
    const file = req.url === '/halfway/' ? 'index.html' : req.url.replace(/^\/halfway\//, '')
    if (!/^(data\/)?[a-z]+\.[a-z0-9]+$/.test(file)) throw Error()
    const buffer = await readFile('dist/' + file)
    res.writeHead(200, { 'Content-Type': types[extname(file)] })
    res.end(buffer)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port + '/halfway/'
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  await checkMobileSwap(browser)
  if (!process.argv.includes('--swap-only')) {
    for (const width of [390, 1440]) await checkPending(browser, width)
    await checkCopyLink(browser)
    await checkApplication(browser)
    if (process.env.CAPTURE) {
      const card = await browser.newPage({ viewport: { width: 1440, height: 841 }, deviceScaleFactor: 2 })
      await card.goto(url)
      await card.locator('#results:not([aria-busy]) .rank').nth(2).waitFor()
      await card.evaluate(() => document.fonts.ready)
      assert.equal(await card.locator('#results h2').textContent(), '1 Av')
      await card.screenshot({ path: 'docs/portfolio.png' })
      await card.close()
    }
  }
} finally {
  await browser?.close()
  server.close()
}

async function checkApplication(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  const failures = [],
    resources = new Set()
  context.on('request', (req) => {
    if (!req.url().startsWith(url)) failures.push('Unexpected request ' + req.url())
    resources.add(req.url().slice(url.length))
  })
  context.on('response', (res) => {
    if (!res.ok()) failures.push(res.status() + ' ' + res.url())
  })
  page.on('pageerror', (e) => failures.push(e.message))
  page.on('console', (msg) => {
    if (['error', 'warning'].includes(msg.type())) failures.push(msg.text())
  })
  // Capture share output without writing to a system clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copied = text
        },
      },
    })
  })
  const $ = (selector) => page.locator(selector)
  const text = (selector) => $(selector).innerText()
  const click = (selector) => $(selector).click()
  const ready = async () => {
    await $('#results:not([aria-busy]) h2').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    )
  }
  async function audit(label) {
    await page.evaluate(axe.source)
    const violations = await page.evaluate(async () =>
      (
        await window.axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          },
        })
      ).violations.map((v) => [v.id, v.nodes.slice(0, 4).map((n) => [n.target, n.failureSummary])]),
    )
    if (violations.length) console.log(JSON.stringify(violations))
    if (violations.length) failures.push([label, violations])
    console.log(label, 'accessibility violations', violations.length)
  }
  async function layout(width, height, label, zoom = 1) {
    await page.setViewportSize({ width, height })
    await page.evaluate((z) => {
      document.body.style.zoom = z
    }, zoom)
    await ready()
    const result = await page.evaluate(() => {
      const cw = document.documentElement.clientWidth
      const box = document.querySelector('canvas').getBoundingClientRect()
      return {
        overflow: document.documentElement.scrollWidth - cw,
        canvas: [Math.round(box.width), Math.round(box.height)],
        offscreen: [...document.querySelectorAll('button,select,article')]
          .filter((node) => {
            const r = node.getBoundingClientRect()
            return r.right > cw + 1 || r.left < -1
          })
          .map((node) => node.id || node.className),
      }
    })
    console.log(label, width, height, result)
    assert.equal(result.overflow, 0)
    assert.deepEqual(result.offscreen, [])
    assert(result.canvas[0] > 200 && result.canvas[1] > 200)
    if (process.env.CAPTURE && ['desktop', 'share', 'mobile'].includes(label))
      await page.screenshot({ path: 'docs/' + label + '.png' })
    if (process.env.EVIDENCE)
      await page.screenshot({ path: process.env.EVIDENCE + '/' + label + '.png', fullPage: true })
  }
  await page.goto(url)
  await ready()
  assert.equal(new URL(page.url()).hash, '#fall26/122/L17/am')
  assert.equal(await text('#originA strong'), '79 St · Upper West Side')
  assert.equal(await text('#originB strong'), 'Myrtle–Wyckoff Avs')
  assert.match(await text('#routes'), /8:18:30 AM/)
  assert.match(await text('#routes'), /8:18 AM/)
  assert.equal(await text('#results h2'), '1 Av')
  assert.equal(await text('.metrics'), '36.5 min total\n·\n0.5 min apart')
  assert.match(await text('#routes'), /Transfer walk · 3 min/)
  assert.match(await text('#routes'), /8:02:30 AM/)
  assert.match(await text('aside'), /Hunters Point Av.*30 min.*18.5 min/)
  const openingNote = '1 Av takes 18.5 min for A and 18 min for B. ' +
    'Myrtle–Wyckoff Avs takes 33.5 min for A and 0 min for B.'
  assert((await text('.note')).includes(openingNote))
  assert.match(await text('aside section'), /saves A 15 min and adds 18 min for B.*3 min more/)

  const links = await page.locator('a').evaluateAll((nodes) => nodes.map((n) => n.href))
  assert.deepEqual(links, ['https://www.mta.info/alerts', 'https://www.mta.info/developers'])
  await layout(1440, 900, 'desktop')
  await audit('desktop')
  await layout(1200, 630, 'share')
  await layout(768, 1024, 'tablet')
  await layout(320, 740, 'narrow')
  await layout(1440, 900, 'zoom', 2)
  await layout(390, 844, 'mobile')
  await audit('mobile')
  await click('#total')
  assert.equal(await text('#results h2'), 'Myrtle–Wyckoff Avs')
  assert.match(await text('#routes'), /Already here/)
  assert((await text('.note')).includes(openingNote))
  await click('#worst')
  await $('.rank').nth(1).click()
  assert.equal(await text('#results h2'), '3 Av')
  assert.match(await text('.note'), /1 min longer/)
  await click('#swap')
  await ready()
  assert.equal(await text('#results h2'), '3 Av')
  assert.match(await text('.barRow.A'), /19.5 min/)
  assert.match(await text('.barRow.B'), /17 min/)
  await click('#swap')
  await ready()
  assert.equal(await text('#results h2'), '3 Av')
  await click('aside button')
  assert.equal(await text('#results h2'), 'Hunters Point Av')
  assert.deepEqual(await $('.barLabel strong').allTextContents(), ['19.5 min', '30 min'])
  await click('aside button')
  await click('#swap')
  await ready()
  assert.equal(await text('#results h2'), '1 Av')
  assert.match(await text('.barRow.A'), /18 min/)
  assert.match(await text('.note'), /0 min for A and 33.5 min for B/)
  assert.match(await text('aside section'), /saves B 15 min and adds 18 min for A/)
  await $('#window').selectOption('sat')
  await ready()
  assert.match(await text('#date'), /19/)
  await $('#limit').selectOption('1')
  await ready()
  await click('#share')
  assert.equal(await page.evaluate(() => window.copied), url + '#fall26/L17/122/sat')
  await click('#reset')
  await ready()
  for (const [index, station] of [
    [1, '7 Av'],
    [2, 'Grand Central–42 St'],
    [0, '1 Av'],
  ]) {
    await click('#examples')
    assert.match(await $('.choice').first().innerText(), /Upper West Side to Bushwick/)
    await $('.choice').nth(index).click()
    await ready()
    assert.equal(await text('#results h2'), station)
  }
  await click('#help')
  assert.match(await text('#content'), /15 minutes.*18.*3 extra minutes/)
  await audit('help dialog')
  await page.keyboard.press('Escape')
  await click('#assumptions')
  await click('#close')
  // The old sample is still a valid explicitly shared journey.
  await page.goto(url + '#fall26/A15/L17/am')
  await ready()
  assert.equal(await text('#results h2'), '14 St–Union Sq')
  assert.match(await text('.barRow.A'), /22 min/)
  assert.match(await text('.barRow.B'), /21 min/)
  await click('#originB')
  await $('#content input').fill('125 St')
  await audit('station search')
  const named = await $('.choice').allTextContents()
  for (const id of ['116', '225', '621', 'A15']) assert(named.some((row) => row.endsWith(id)))
  await $('#content input').fill('621')
  await page.keyboard.press('Enter')
  await ready()
  assert.match(await text('.barRow.A'), /125 St · A15/)
  assert.match(await text('.barRow.B'), /125 St · 621/)
  assert.equal(await text('#results h2'), '161 St–Yankee Stadium')
  await click('#originB')
  await $('#content input').fill('A15')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await ready()
  assert.match(await text('.metrics'), /^0 min total/)
  assert.match(await text('.note'), /Neither of you needs a train/)
  assert.deepEqual(await $('.summary').allTextContents(), ['Already here', 'Already here'])
  await click('#total')
  assert.equal(await text('#results h2'), '125 St')
  await click('#worst')
  await click('#originA')
  await $('#content input').fill('invalid station')
  assert.equal(await $('.choice').count(), 0)
  await $('#content input').fill('701')
  await page.keyboard.press('Enter')
  await ready()
  await click('#originB')
  await $('#content input').fill('L29')
  await page.keyboard.press('Enter')
  await ready()
  await $('#limit').focus()
  await $('#limit').selectOption('0')
  await ready()
  assert.equal(await text('#results h2'), 'No shared station')
  assert(await $('#explore').isDisabled())
  assert.equal(await $('.rank, #routes article').count(), 0)
  await click('#swap')
  await ready()
  assert.equal(await text('#results h2'), 'No shared station')
  await click('#results button')
  await ready()
  assert.equal(await $('#limit').inputValue(), '2')
  assert.equal(await text('#results h2'), 'Metropolitan Av')
  assert(await $('#explore').isEnabled())
  await click('#reset')
  await ready()
  await click('#explore')
  await $('#content input').fill('720')
  await page.keyboard.press('Enter')
  assert.equal(await text('#results h2'), 'Hunters Point Av')
  await click('#reset')
  await ready()
  const canvas = $('#diagram')
  // Select the blue start, using the rendered marker rather than a hard-coded pixel.
  const xy = await canvas.evaluate((c) => {
    const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
    for (let y = 50; y < c.height - 2; y++)
      for (let x = 0; x < c.width; x++) {
        const i = 4 * (x + y * c.width)
        if (pixels[i] === 35 && pixels[i + 1] === 85 && pixels[i + 2] === 229) return { x, y }
      }
  })
  assert(xy)
  const atOrigin = async (dx = 0, dy = 0) => {
    await canvas.hover({ position: { x: xy.x + dx, y: xy.y + dy } })
    return await $('#hover').isVisible() && (await text('#hover')).endsWith('122')
  }
  assert(await atOrigin())
  await canvas.focus()
  await page.keyboard.press('ArrowRight')
  assert(await atOrigin(-40))
  await page.keyboard.press('Home')
  assert(await atOrigin())
  await click('#in')
  assert(!(await atOrigin()))
  await click('#out')
  await click('#fit')
  const box = await canvas.boundingBox()
  await page.mouse.move(box.x + 50, box.y + 100)
  await page.mouse.down()
  await page.mouse.move(box.x + 70, box.y + 110)
  await page.mouse.up()
  assert(await atOrigin(20, 10))
  await click('#fit')
  assert(await atOrigin())
  // The station label, including its white area, must act like its marker.
  const label = { x: xy.x, y: xy.y - 24 }
  await canvas.hover({ position: label })
  assert.match(await text('#hover'), /79 St · 122/)
  await canvas.click({ position: label })
  assert.equal(await text('#results h2'), '79 St')
  await click('#reset')
  await ready()
  await canvas.click({ position: xy })
  assert.equal(await text('#results h2'), '79 St')
  await page.goto(url + '#fall26/ZZZ/L17/am')
  await ready()
  assert.match(await text('#notice'), /Invalid trip/)
  assert.equal(await text('#results h2'), '1 Av')
  await page.goto(url + '#fall26/701/D26/pm')
  await ready()
  assert.equal(await text('#results h2'), '7 Av')
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto(url + '#fall26/112/239/am')
  await ready()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  await click('#originA')
  await $('#content input').fill('M08')
  await page.keyboard.press('Enter')
  await ready()
  assert.equal(new URL(page.url()).hash, '#fall26/L17/239/am')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  console.log('Repeated names, identical starts, aliases, swaps, empty states and map labels passed')
  console.log('Requested project assets', [...resources].sort())
  assert.deepEqual(failures, [])
  console.log('Controls, ranking, links, keyboard, map, errors and local-only network passed')
}

// Keep keyboard focus on each origin while a touch lands on the overlapping button.
async function checkMobileSwap(browser) {
  const context = await browser.newContext({ hasTouch: true, isMobile: true })
  const page = await context.newPage()
  const failures = []
  page.setDefaultTimeout(6000)
  page.on('pageerror', (error) => failures.push(error.message))
  const swap = page.locator('#swap')
  const ready = () => page.locator('#results:not([aria-busy]) .rank').nth(1).waitFor()
  const original = ['17 min', '19.5 min']
  for (const width of [320, 360, 375, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto(url)
    await ready()
    await page.locator('.rank').nth(1).tap()
    for (const [origin, tab, offset, key] of [
      ['originA', 'Shift+Tab', -7, 'Enter'],
      ['originB', 'Tab', 7, 'Space'],
    ]) {
      await swap.focus()
      await page.keyboard.press(tab)
      assert(await page.locator('#' + origin + ':focus-visible').count())
      const { x, y, hits } = await swap.evaluate((button) => {
        const box = button.getBoundingClientRect()
        const x = box.left + box.width / 2
        const y = box.top + box.height / 2
        const hits = [-7, 0, 7].map((dy) => document.elementFromPoint(x, y + dy)?.closest('button')?.id)
        return { x, y, hits }
      })
      await page.touchscreen.tap(x, y + offset)
      const dialog = page.locator('#modal[open]')
      console.log(width, origin, 'top/center/bottom:', hits.join('/'), 'picker opened:', await dialog.count())
      if (await dialog.count()) {
        failures.push(width + ' ' + origin + ' intercepted Swap')
        await page.keyboard.press('Escape')
        continue
      }
      assert.deepEqual(hits, ['swap', 'swap', 'swap'])
      await ready()
      assert.equal(await page.locator('#results h2').textContent(), '3 Av')
      assert.deepEqual(await page.locator('.barLabel strong').allTextContents(), [...original].reverse())
      assert.equal(new URL(page.url()).hash, '#fall26/L17/122/am')
      await swap.focus()
      await page.keyboard.press(key)
      await ready()
      assert.equal(await page.locator('#results h2').textContent(), '3 Av')
      assert.deepEqual(await page.locator('.barLabel strong').allTextContents(), original)
      assert.equal(new URL(page.url()).hash, '#fall26/122/L17/am')
      assert(await page.locator('#swap:focus-visible').count())
    }
  }
  await context.close()
  assert.deepEqual(failures, [])
  console.log('Mobile touch, Enter and Space preserved 3 Av and reversed both journeys')
}

// Each recipient opens the actual copied URL in a clean context. No system clipboard.
async function checkCopyLink(browser) {
  const original = url + '#fall26/122/L17/am'
  async function visit(href) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    page.setDefaultTimeout(6000)
    await page.addInitScript(() => {
      window.writes = []
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: (link) => new Promise((resolve, reject) => {
            window.writes.push({ link, resolve, reject })
          }),
        },
      })
    })
    await page.goto(href)
    await page.locator('#results:not([aria-busy]) .rank').nth(2).waitFor()
    return page
  }
  const page = await visit(original)
  const copy = page.getByRole('button', { name: 'Copy link', exact: true })
  const scope = page.locator('#linkScope')
  const ready = () => page.locator('#results:not([aria-busy]) h2').waitFor()
  const finish = (ok) => page.evaluate((ok) => {
    const write = window.writes.at(-1)
    if (ok) write.resolve()
    else write.reject(new Error('Denied'))
    return write.link
  }, ok)
  assert(await scope.isHidden())
  await page.click('#total')
  for (const width of [320, 360, 366, 375, 390, 681, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    assert(await copy.evaluate((button) =>
      document.querySelector('h1').getBoundingClientRect().right <= button.getBoundingClientRect().left &&
      document.documentElement.scrollWidth <= innerWidth
    ), 'Copy link layout at ' + width)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  for (const step of ['total', 'another', 'limited']) {
    if (step === 'another') await page.locator('.rank').nth(1).click()
    if (step === 'limited') await page.selectOption('#limit', '1')
    await ready()
    const station = await page.innerText('#results h2')
    assert.equal(station, step === 'total' ? 'Myrtle–Wyckoff Avs' : '14 St')
    assert(await scope.isVisible())
    assert.match(await scope.innerText(), /only the two starting stations and departure replay.*top result.*Minimize longer trip.*2 transfers/)
    await copy.click()
    const link = await finish(true)
    assert.equal(link, original)
    const recipient = await visit(link)
    assert.equal(await recipient.getAttribute('#worst', 'aria-pressed'), 'true')
    assert.equal(await recipient.inputValue('#limit'), '2')
    assert.equal(await recipient.innerText('#results h2'), '1 Av')
    assert(await recipient.locator('#linkScope').isHidden())
    console.log(step, station, '→ fresh recipient at 1 Av, longer trip, cap 2', new URL(link).hash)
    await recipient.close()
  }
  await page.click('#worst')
  assert(await scope.isVisible()) // Transfer limit alone.
  await page.click('#reset')
  await ready()
  assert(await scope.isHidden())
  await page.locator('.rank').nth(1).click()
  assert(await scope.isVisible()) // Station selection alone.
  await copy.evaluate((button) => { button.click(); button.click(); button.click() })
  assert.equal(await page.evaluate(() => window.writes.length), 4)
  assert(await copy.isDisabled())
  await page.selectOption('#window', 'sat')
  await ready()
  await page.focus('#window')
  assert.equal(await finish(false), original)
  assert(await page.locator('#window:focus').count())
  assert(await page.locator('#modal').isHidden())
  assert.match(await page.innerText('#notice'), /Link not copied/)
  assert(await copy.isEnabled())

  await copy.click()
  await page.click('#help')
  const heading = await page.innerText('#heading')
  await finish(false)
  assert.equal(await page.innerText('#heading'), heading)
  await page.keyboard.press('Escape')
  await copy.click()
  await page.selectOption('#window', 'am')
  await ready()
  assert.equal(await finish(true), url + '#fall26/122/L17/sat')
  assert.match(await page.innerText('#notice'), /earlier trip/)

  await page.evaluate(() => history.replaceState(null, '', '?omit=1' + location.hash))
  await copy.focus()
  await page.keyboard.press('Enter')
  assert.equal(await finish(false), original)
  const field = page.getByRole('textbox', { name: 'Trip link' })
  assert.equal(await field.inputValue(), original)
  assert(await field.evaluate((el) => el.readOnly && el === document.activeElement &&
    el.selectionStart === 0 && el.selectionEnd === el.value.length))
  await page.keyboard.press('Escape')
  assert(await copy.isEnabled())
  await page.close()
  console.log('Copy scope, duplicate guard, changed trip, dialog focus and manual fallback passed')
}

async function checkPending(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } })
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => {
    // Hold real timetable replies, not the requests or route calculations.
    window.replies = {}
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args)
        this.addEventListener('message', (e) => {
          if (e.data.request === 1) return
          e.stopImmediatePropagation()
          window.replies[e.data.request] = (fail) =>
            this.onmessage({ data: fail ? { request: e.data.request, error: true } : e.data })
        })
      }
    }
  })
  await page.goto(url + '#fall26/122/L17/am')
  const text = (selector) => page.locator(selector).innerText()
  const click = (selector) => page.locator(selector).click()
  const release = async (id, fail = false) => {
    await page.waitForFunction((id) => id in window.replies, id)
    await page.evaluate(([id, fail]) => window.replies[id](fail), [id, fail])
  }
  await page.locator('#results:not([aria-busy]) .rank').nth(1).waitFor()
  const pending = async () => {
    assert.equal(await page.getAttribute('#results', 'aria-busy'), 'true')
    assert.equal(await page.locator('#routes > *, .rank, #results h2').count(), 0)
    assert(await page.locator('#explore').isDisabled())
    assert(await page.locator('.searching').isVisible())
  }
  const firstBoard = (side) =>
    page.locator('article.' + side + ' p').filter({ hasText: /^Board / }).first().innerText()
  const oldRank = await page.locator('.rank').nth(1).elementHandle()
  await click('#swap')
  await pending()
  await click('#total')
  await oldRank.evaluate((row) => row.click())
  await page.click('#diagram')
  assert.match(await page.getAttribute('#diagram', 'aria-label'), /Starting stations only/)
  await pending()
  assert.equal(await page.getAttribute('#total', 'aria-pressed'), 'true')
  await release(2)
  assert.equal(await text('#results h2'), 'Myrtle–Wyckoff Avs')
  assert.equal(await text('article.A .summary'), 'Already here')
  assert.match(await firstBoard('B'), /79 St$/)
  await click('#worst')
  assert.equal(await text('article.A h3'), 'Myrtle–Wyckoff Avs')
  assert.match(await firstBoard('A'), /Myrtle–Wyckoff Avs$/)
  assert.match(await firstBoard('B'), /79 St$/)

  await page.locator('.rank').nth(1).click()
  await click('#swap')
  await click('#swap')
  await pending()
  await release(4)
  assert.equal(await text('#results h2'), '3 Av')
  const correct = await text('#routes')
  await release(3)
  assert.equal(await text('#routes'), correct)
  await page.selectOption('#window', 'sat')
  await click('#worst')
  await pending()
  assert.match(await text('#date'), /Sat, Dec 19/)
  await release(5)
  assert.match(await firstBoard('A'), /^Board 11:.*Myrtle–Wyckoff Avs$/)
  assert.match(await firstBoard('B'), /^Board 11:.*79 St$/)
  await page.selectOption('#limit', '0')
  await pending()
  await release(6)
  assert.equal(await text('#cap'), 'Direct only')
  assert.equal(await text('#results h2'), '14 St')
  assert.deepEqual(await page.locator('#routes .summary').allTextContents(), ['Direct', 'Direct'])

  await click('#reset')
  await release(7)
  await click('#explore')
  await page.evaluate(() => { location.hash = '#fall26/701/D26/pm' })
  await page.locator('#results[aria-busy]').waitFor()
  assert(await page.locator('#modal').isHidden())
  await pending()
  await release(8, true)
  await click('#total')
  assert.match(await text('#results'), /Try again/)
  assert(await page.locator('#explore').isDisabled())
  assert.equal(await page.locator('#routes > *').count(), 0)
  await click('#reset')
  await release(9)
  assert.equal(await text('#results h2'), '1 Av')
  assert(await page.locator('#explore').isEnabled())
  assert.deepEqual(errors, [])
  await page.close()
  console.log(width, 'pending swaps, goal, reverse delivery, Saturday, direct, hash, error and recovery passed')
}
