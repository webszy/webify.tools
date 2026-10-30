import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

const origin = process.argv[2] || 'http://localhost:3001'
const evidence = resolve(process.argv[3] || '/tmp/webify-dock-orbit-evidence')
mkdirSync(`${evidence}/frames`, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext()
const page = await context.newPage()
const report = { browser: browser.version(), views: [], samples: [], checks: [], errors: [] }
page.on('pageerror', error => report.errors.push(String(error)))
const open = async (locale = 'en') => {
  await page.goto(origin + (locale === 'en' ? '/' : `/${locale}/`))
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  await page.locator('.dockbar-border-beam').first().waitFor()
  await page.addStyleTag({ content: '#nuxt-devtools-container, nuxt-devtools-frame, nuxt-devtools-inspect-panel { display: none !important; }' })
}
const geometry = () => page.evaluate(() => {
  const dock = document.querySelector('.dockbar-surface')
  const box = dock.getBoundingClientRect()
  const svg = document.querySelector('.dockbar-border-light')
  const path = svg.querySelector('rect')
  const shape = path.getBBox()
  const border = getComputedStyle(dock)
  const line = getComputedStyle(path)
  const label = document.querySelector('.dockbar-toggle-label')
  return {
    viewport: [innerWidth, innerHeight], dock: box.toJSON(), svg: svg.getBoundingClientRect().toJSON(),
    path: { x: shape.x, y: shape.y, width: shape.width, height: shape.height, radius: parseFloat(line.rx), length: path.getTotalLength() },
    borderRadius: parseFloat(border.borderRadius), overflow: document.documentElement.scrollWidth > innerWidth,
    labelClipped: label.scrollWidth > label.clientWidth || label.scrollHeight > label.clientHeight,
    pointerEvents: getComputedStyle(svg).pointerEvents, hiddenFromAT: svg.getAttribute('aria-hidden'),
    titleClipped: [...document.querySelectorAll('.dockbar-shortcut-copy > span')].some(element => element.clientWidth > 0 && (element.scrollWidth > element.clientWidth || element.scrollHeight > element.clientHeight)),
  }
})
try {
  for (const locale of ['en', 'zh-cn', 'zh-tw', 'ja', 'es']) {
    for (const [width, height] of [[1440, 900], [1366, 768], [1280, 720], [768, 900], [390, 844], [320, 740]]) {
      await page.setViewportSize({ width, height })
      await open(locale)
      const view = await geometry()
      report.views.push({ locale, ...view })
      assert.equal(view.overflow, false)
      assert.equal(view.labelClipped, false)
      assert.equal(view.titleClipped, false)
      assert.equal(view.hiddenFromAT, 'true')
      assert.equal(view.pointerEvents, 'none')
      assert.ok(Math.abs(view.svg.x - view.dock.x) < .1 && Math.abs(view.svg.y - view.dock.y) < .1)
      assert.ok(Math.abs(view.svg.width - view.dock.width) < .1 && Math.abs(view.svg.height - view.dock.height) < .1)
      assert.ok(Math.abs(view.path.width - (view.dock.width - 2)) < .1)
      assert.ok(Math.abs(view.path.height - (view.dock.height - 2)) < .1)
      assert.ok(Math.abs(view.path.radius - (view.borderRadius - 1)) < .1)
      if (width >= 1280) assert.ok(view.dock.width <= 1144 && view.dock.x >= 24)
      if (locale === 'en' && width >= 1280) assert.equal(view.dock.height, 94)
      if (['en', 'zh-cn'].includes(locale) && [1440, 390].includes(width)) await page.screenshot({ path: `${evidence}/home-${locale}-${width}.png` })
    }
  }
  report.checks.push('30 locale/viewport combinations: SVG follows the actual rounded border, labels remain visible, no horizontal overflow')
  await page.setViewportSize({ width: 1440, height: 900 })
  await open()
  const clip = await page.locator('.dockbar-surface').boundingBox()
  // Capture real elapsed time, without seeking, pausing or accelerating animations.
  const started = Date.now()
  for (let frame = 0; frame <= 96; frame++) {
    const delay = started + frame * 250 - Date.now()
    if (delay > 0) await page.waitForTimeout(delay)
    const sample = await page.evaluate(() => {
      const paths = [...document.querySelectorAll('.dockbar-border-beam')]
      const animation = paths[0].getAnimations()[0]
      const duration = animation.effect.getTiming().duration
      const time = Number(animation.currentTime)
      const cycleTime = time % duration
      const phase = (Math.min(cycleTime / 8000, 1) + .10) % 1
      const length = paths[0].getTotalLength()
      const head = paths[0].getPointAtLength(length * phase)
      return {
        time, duration, cycleTime, opacity: parseFloat(getComputedStyle(paths[0]).opacity), strokeWidth: parseFloat(getComputedStyle(paths[0]).strokeWidth), phase, head: { x: head.x, y: head.y },
        heads: paths.map(path => parseFloat(getComputedStyle(path).strokeDasharray) - parseFloat(getComputedStyle(path).strokeDashoffset)),
        transforms: paths.map(path => getComputedStyle(path).transform),
        box: document.querySelector('.dockbar').getBoundingClientRect().toJSON(),
      }
    })
    report.samples.push({ frame, elapsed: Date.now() - started, ...sample })
    assert.equal(sample.duration, 20000)
    assert.equal(sample.strokeWidth, 2)
    if (sample.cycleTime > 500 && sample.cycleTime < 7500) assert.ok(sample.opacity > .99)
    if (sample.cycleTime >= 8000) assert.equal(sample.opacity, 0)
    assert.ok(Math.max(...sample.heads) - Math.min(...sample.heads) < .01, 'All fade layers form one head')
    assert.ok(sample.transforms.every(transform => transform === 'none'))
    assert.equal(sample.box.width, clip.width)
    assert.equal(sample.box.height, clip.height)
    await page.screenshot({ path: `${evidence}/frames/${String(frame).padStart(3, '0')}.png`, clip: { x: clip.x - 8, y: clip.y - 8, width: clip.width + 16, height: clip.height + 16 } })
  }
  const first = report.samples[0]
  const last = report.samples.at(-1)
  report.observedPeriod = last.time - first.time
  assert.ok(report.observedPeriod >= 23000)
  const resting = report.samples.filter(sample => sample.time >= 8000 && sample.time < 20000)
  assert.ok(resting.length >= 40)
  assert.ok(resting.every(sample => sample.opacity === 0))
  assert.ok(resting.every(sample => Math.abs(sample.heads[0] - resting[0].heads[0]) < .01))
  assert.ok(report.samples.some(sample => sample.time > 20500 && sample.opacity > .99))
  for (let index = 1; index < report.samples.length; index++) {
    const prev = report.samples[index - 1]
    const next = report.samples[index]
    const delta = next.time - prev.time
    assert.ok(delta > 0 && delta < 800)
    const travelled = Math.hypot(next.head.x - prev.head.x, next.head.y - prev.head.y)
    const length = (await geometry()).path.length
    assert.ok(travelled <= length * delta / 8000 + 2, 'No jump at corners or wrap')
  }
  report.checks.push('24 seconds captured live: 8s full orbit, 12s invisible rest, then reappearance; one co-moving beam, no corner jumps or layout motion')
  // Resize the live Dock without reloading; the same SVG nodes follow the shell.
  for (const [width, height] of [[1366, 768], [1280, 720], [390, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    const view = await geometry()
    assert.ok(Math.abs(view.svg.width - view.dock.width) < .1)
    assert.ok(Math.abs(view.path.width - view.dock.width + 2) < .1)
  }
  report.checks.push('Live viewport changes preserve the SVG boundary alignment')
  // Exercise the real document visibility event, using a deterministic hidden state.
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForFunction(() => document.querySelector('.dockbar')?.getAttribute('data-page-visible') === 'false')
  assert.equal(await page.locator('.dockbar-border-beam').first().evaluate(element => getComputedStyle(element).animationPlayState), 'paused')
  const paused = await page.locator('.dockbar-border-beam').first().evaluate(element => Number(element.getAnimations()[0].currentTime))
  await page.waitForTimeout(350)
  const stillPaused = await page.locator('.dockbar-border-beam').first().evaluate(element => Number(element.getAnimations()[0].currentTime))
  assert.ok(Math.abs(stillPaused - paused) < 20)
  await page.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')) })
  await page.waitForFunction(() => document.querySelector('.dockbar')?.getAttribute('data-page-visible') === 'true')
  report.checks.push('Simulated document visibilitychange pauses and resumes the loop')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await page.locator('.dockbar-border-light').evaluate(element => getComputedStyle(element).display), 'none')
  assert.equal(await page.locator('.dockbar-border-beam').first().evaluate(element => element.getAnimations().length), 0)
  await page.locator('.dockbar-toggle').click()
  await page.locator('.dockbar-search input').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.dockbar-launcher').waitFor({ state: 'hidden' })
  report.checks.push('Reduced motion removes the decorative animation and preserves the launcher')
  const fallback = await browser.newContext()
  await fallback.addInitScript(() => {
    const supports = CSS.supports.bind(CSS)
    CSS.supports = (...args) => args[0] === 'rx' ? false : supports(...args)
  })
  const fallbackPage = await fallback.newPage()
  await fallbackPage.goto(origin)
  await fallbackPage.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  assert.equal(await fallbackPage.locator('.dockbar-border-light').count(), 0)
  await fallbackPage.locator('.dockbar-toggle').click()
  await fallbackPage.locator('.dockbar-search input').waitFor()
  await fallback.close()
  report.checks.push('Simulated unsupported SVG geometry retains the static Dock and functioning launcher')
  assert.deepEqual(report.errors, [])
} catch (error) {
  report.failure = error.stack || String(error)
  throw error
} finally {
  writeFileSync(`${evidence}/motion-report.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
