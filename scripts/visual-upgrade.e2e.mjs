import { closeBrowser, evidenceDirectory, localOrigin, openTestPage } from './lib/local-e2e.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
// Keep the original output-only invocation and support the standard origin/output pair.
const [first, second] = process.argv.slice(2)
const hasOrigin = /^https?:/i.test(first ?? '')
const origin = localOrigin(hasOrigin ? first : undefined)
const out = evidenceDirectory('visual-upgrade', hasOrigin ? second : first)
mkdirSync(out, { recursive: true })
const { browser, page } = await openTestPage(origin)
const report = { errors: [], consoleErrors: [], externalHosts: [], views: [], checks: [] }
page.on('pageerror', e => report.errors.push(String(e)))
page.on('console', m => { if (m.type() === 'error') report.consoleErrors.push(m.text()) })
page.on('request', r => { if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== origin) report.externalHosts.push(new URL(r.url()).hostname) })
try {
  for (const locale of ['en','zh-cn','zh-tw','ja','es']) {
    for (const [width,height] of [[1440,900],[1366,768],[1280,720],[768,900],[390,844],[360,800],[320,740]]) {
      await page.setViewportSize({ width,height })
      await page.goto(`${origin}/${locale === 'en' ? '' : locale+'/'}`)
      await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
      await page.locator('.tool-card').first().waitFor()
      const metrics = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, h1: document.querySelectorAll('h1').length, card: document.querySelector('.tool-card').getBoundingClientRect().toJSON(), dock: document.querySelector('.dockbar').getBoundingClientRect().toJSON(), heading: getComputedStyle(document.querySelector('h1')).fontSize }))
      report.views.push({ locale,width,height,...metrics })
      assert.equal(metrics.overflow,false, `${locale} ${width} overflow`)
      assert.equal(metrics.h1,1)
      assert.ok(metrics.card.width > 0 && metrics.card.height > 0 && metrics.dock.width > 0 && metrics.dock.height > 0)
      if (locale === 'en' && [1440,390].includes(width)) await page.screenshot({ animations: 'disabled', path: `${out}/home-${width}.png` })
      await page.locator('.home-hero-search').click()
      await page.locator('.dockbar-search input').waitFor()
      await page.locator('.dockbar-search input').fill('compress')
      await page.locator('a.dockbar-tool').first().waitFor()
      assert.ok(await page.locator('a.dockbar-tool').count() > 0)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'search panel overflow')
      await page.keyboard.press('ArrowDown')
      assert.ok(await page.locator('a.dockbar-tool:focus').count())
      if (locale === 'en' && width === 390) await page.screenshot({ animations: 'disabled', path: `${out}/search-mobile.png` })
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => document.activeElement?.classList.contains('home-hero-search'))
    }
  }
  await page.setViewportSize({ width:1440,height:900 })
  await page.keyboard.press('Control+k')
  await page.locator('.dockbar-search input').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.dockbar-toggle').click()
  await page.locator('.dockbar-search input').waitFor()
  await page.screenshot({ animations: 'disabled', path: `${out}/launcher-desktop.png` })
  await page.keyboard.press('Escape')
  await page.emulateMedia({ reducedMotion:'reduce' })
  await page.goto(origin + '/')
  assert.equal(await page.locator('.home-hero-title').evaluate(e => getComputedStyle(e).animationName),'none')
  report.checks.push('35 localized responsive home/search checks; keyboard navigation, Esc, focus restoration, Ctrl+K, W launcher, reduced motion')
  assert.deepEqual(report.errors, [])
  assert.deepEqual(report.consoleErrors, [])
  assert.deepEqual(report.externalHosts, [])
} finally {
  report.externalHosts = [...new Set(report.externalHosts)]
  try { await closeBrowser(browser) }
  finally { writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2)) }
}
