import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const out = process.argv[2] || '/tmp/webify-visual-evidence'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage()
const report = { errors: [], consoleErrors: [], externalHosts: [], views: [], checks: [] }
page.on('pageerror', e => report.errors.push(String(e)))
page.on('console', m => { if (m.type() === 'error') report.consoleErrors.push(m.text()) })
page.on('request', r => { if (/^https?:/.test(r.url()) && !r.url().startsWith('http://localhost:3001')) report.externalHosts.push(new URL(r.url()).hostname) })
try {
  await page.goto('file:///Volumes/Development/Templates/apps/flowcraft/targets/flowcraft/clone/index.html')
  for (const file of ['assets/css/00-22p82llcoxbse.css', 'assets/css/01-35ixt6fmpia-n.css', 'styles.css']) await page.addStyleTag({ content: readFileSync('/Volumes/Development/Templates/apps/flowcraft/targets/flowcraft/clone/' + file, 'utf8') })
  report.reference = await page.evaluate(() => ({ root: ['--background','--foreground','--primary','--muted-foreground','--border','--color-violet','--color-night'].map(k => [k, getComputedStyle(document.documentElement).getPropertyValue(k)]), body: { color: getComputedStyle(document.body).color, background: getComputedStyle(document.body).backgroundColor }, buttons: [...document.querySelectorAll('button,a')].filter(e => /Get Started|Start Your|Book a/.test(e.textContent)).slice(0,4).map(e => ({ text: e.textContent, background: getComputedStyle(e).backgroundColor, color: getComputedStyle(e).color })) }))
  report.errors = []; report.consoleErrors = []; report.externalHosts = []
  for (const locale of ['en','zh-cn','zh-tw','ja','es']) {
    for (const [width,height] of [[1440,900],[1366,768],[1280,720],[768,900],[390,844],[360,800],[320,740]]) {
      await page.setViewportSize({ width,height })
      await page.goto(`http://localhost:3001/${locale === 'en' ? '' : locale+'/'}`)
      await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
      await page.locator('.tool-card').first().waitFor()
      const metrics = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, h1: document.querySelectorAll('h1').length, card: document.querySelector('.tool-card').getBoundingClientRect().toJSON(), dock: document.querySelector('.dockbar').getBoundingClientRect().toJSON(), heading: getComputedStyle(document.querySelector('h1')).fontSize }))
      report.views.push({ locale,width,height,...metrics })
      assert.equal(metrics.overflow,false, `${locale} ${width} overflow`)
      assert.equal(metrics.h1,1)
      if (locale === 'en' && [1440,390].includes(width)) await page.screenshot({ animations: 'disabled', path: `${out}/home-${width}.png` })
      await page.locator('.home-hero-search').click()
      await page.locator('.dockbar-search input').waitFor()
      await page.locator('.dockbar-search input').fill('compress')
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
  await page.goto('http://localhost:3001/')
  assert.equal(await page.locator('.home-hero-title').evaluate(e => getComputedStyle(e).animationName),'none')
  report.checks.push('35 localized responsive home/search checks; keyboard navigation, Esc, focus restoration, Ctrl+K, W launcher, reduced motion')
} finally {
  report.externalHosts = [...new Set(report.externalHosts)]
  writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2))
  await browser.close()
}
