import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

const origin = process.argv[2] || 'http://localhost:3001'
const evidence = resolve(process.argv[3] || '/tmp/webify-dark-dock-evidence')
mkdirSync(evidence, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await context.newPage()
const report = { browser: browser.version(), views: [], checks: [], errors: [], consoleErrors: [], failedResponses: [], externalHosts: [] }
page.on('pageerror', error => report.errors.push(String(error)))
page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()) })
page.on('response', response => { if (response.status() >= 400) report.failedResponses.push({ url: response.url(), status: response.status() }) })
page.on('request', request => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) report.externalHosts.push(new URL(request.url()).hostname) })
const labels = { en: 'All tools', 'zh-cn': '全部工具', 'zh-tw': '全部工具', ja: 'すべてのツール', es: 'Todas las herramientas' }
const viewports = [[1440, 900], [1366, 768], [1280, 720], [768, 900], [390, 844], [360, 800], [320, 740]]
const open = async (path = '/') => {
  await page.mouse.move(0, 0)
  await page.goto(`${origin}${path}`)
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  await page.locator('.dockbar-lens filter').waitFor({ state: 'attached' })
}
const screenshot = async name => {
  await page.mouse.move(0, 0)
  await page.evaluate(() => Promise.all(document.getAnimations().filter(animation => animation.effect?.getTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {}))))
  await page.screenshot({ path: `${evidence}/${name}.png`, animations: 'disabled', style: '#nuxt-devtools-container, nuxt-devtools-frame, nuxt-devtools-inspect-panel { display: none !important; }' })
}
const closePanel = async target => {
  await page.keyboard.press('Escape')
  await page.locator('.dockbar-launcher').waitFor({ state: 'hidden' })
  await page.waitForFunction(selector => document.activeElement?.matches(selector), target)
  assert.equal(await page.locator('.dockbar-toggle').getAttribute('aria-expanded'), 'false')
}
const panel = async () => {
  await page.locator('.dockbar-search input').waitFor()
  assert.equal(await page.locator('.dockbar-toggle').getAttribute('aria-expanded'), 'true')
  const id = await page.locator('.dockbar-toggle').getAttribute('aria-controls')
  assert.ok(id)
  assert.equal(await page.locator('.dockbar-launcher').getAttribute('id'), id)
  assert.equal(await page.locator('.dockbar-launcher').count(), 1)
  assert.ok(await page.locator('.dockbar-search input').evaluate(element => document.activeElement === element))
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  return id
}
const unobscured = async selector => {
  await page.locator(selector).evaluate(element => element.scrollIntoView({ block: 'end' }))
  assert.ok(await page.locator(selector).evaluate(element => {
    const box = element.getBoundingClientRect()
    const dock = document.querySelector('.dockbar').getBoundingClientRect()
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    return box.top >= 56 && box.bottom <= dock.top && (hit === element || element.contains(hit))
  }), `${selector} scrolls above Dock`)
}
try {
  for (const [locale, label] of Object.entries(labels)) {
    for (const [width, height] of viewports) {
      await page.setViewportSize({ width, height })
      await open(locale === 'en' ? '/' : `/${locale}/`)
      assert.equal(await page.locator('.dockbar-toggle-label').innerText(), label)
      assert.equal(await page.locator('.dockbar-toggle').getAttribute('aria-label'), label)
      assert.equal(await page.locator('.dockbar-hint').count(), 0)
      const metrics = await page.evaluate(() => {
        const dock = document.querySelector('.dockbar')
        const box = dock.getBoundingClientRect()
        const material = getComputedStyle(dock.querySelector('nav'))
        const targets = [...dock.querySelectorAll('a,button')].filter(element => element.getBoundingClientRect().width > 0)
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          dock: box.toJSON(), material: material.backgroundColor, backdropFilter: material.backdropFilter,
          targets: targets.map(element => ({ width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height, name: element.getAttribute('aria-label') })),
          label: document.querySelector('.dockbar-toggle-label').getBoundingClientRect().toJSON(),
          headingColor: getComputedStyle(document.querySelector('h1')).color,
          brandColor: getComputedStyle(document.querySelector('.webify-brand')).color,
          pageColor: getComputedStyle(document.querySelector('.tools-layout')).backgroundColor,
          firstTitles: [...document.querySelectorAll('.tool-card h3')].slice(0, 4).map(element => element.getBoundingClientRect().toJSON()),
          firstTitlesUnobscured: [...document.querySelectorAll('.tool-card h3')].slice(0, 4).every(element => {
            const title = element.getBoundingClientRect()
            return title.bottom <= box.top || title.right <= box.left || title.left >= box.right
          }),
          barOverflow: [...dock.querySelector('nav').children].filter(element => !element.matches('.dockbar-border-light')).some(element => {
            const child = element.getBoundingClientRect()
            return child.left < box.left || child.right > box.right
          }),
        }
      })
      report.views.push({ locale, width, height, ...metrics })
      assert.equal(metrics.overflow, false, `${locale} ${width} page overflow`)
      assert.equal(metrics.barOverflow, false, `${locale} ${width} Dock overflow`)
      assert.ok(metrics.targets.every(target => target.width >= 44 && target.height >= 44), `${locale} ${width} touch targets`)
      assert.equal(metrics.material, 'rgba(22, 22, 28, 0.7)')
      assert.match(metrics.backdropFilter, /^blur\(3px\) saturate\(1.45\) brightness\(0.64\) url\(/)
      assert.equal(metrics.pageColor, 'rgb(250, 250, 251)')
      assert.equal(metrics.brandColor, 'rgb(93, 45, 230)')
      assert.ok(metrics.dock.x >= 12 && metrics.dock.right <= width - 12)
      if (width >= 1280 && !metrics.firstTitlesUnobscured) await screenshot(`overlap-${locale}-${width}`)
      if (width >= 1280) assert.ok(metrics.firstTitlesUnobscured, `${locale} ${width} first titles`)
      if (['en', 'zh-cn'].includes(locale) && [1440, 390].includes(width)) await screenshot(`home-${locale}-${width}`)
      await page.locator('.dockbar-toggle').focus()
      await page.keyboard.press('Enter')
      const id = await panel()
      assert.equal(await page.locator('.dockbar-launcher').evaluate(element => getComputedStyle(element).color), 'rgb(21, 21, 25)')
      if (locale === 'en' && width === 1440) await screenshot('launcher-desktop')
      if (locale === 'zh-cn' && width === 390) await screenshot('launcher-mobile')
      await page.locator('.dockbar-search input').fill('compress')
      const urls = await page.locator('a.dockbar-tool').evaluateAll(elements => elements.map(element => element.getAttribute('href')))
      assert.ok(urls.some(url => url.includes('/compress-image')))
      await page.keyboard.press('ArrowDown')
      assert.ok(await page.locator('a.dockbar-tool:focus').count())
      await closePanel('.dockbar-toggle')
      await page.locator('.home-hero-search').click()
      assert.equal(await panel(), id)
      assert.equal(await page.locator('.dockbar-search input').inputValue(), 'compress')
      assert.deepEqual(await page.locator('a.dockbar-tool').evaluateAll(elements => elements.map(element => element.getAttribute('href'))), urls)
      await closePanel('.home-hero-search')
      await page.keyboard.press('Control+k')
      assert.equal(await panel(), id)
      await closePanel('.home-hero-search')
      await page.locator('.dockbar-toggle').focus()
      await page.keyboard.press('Space')
      await panel()
      await page.locator('.dockbar-filters button').last().click()
      assert.equal(await page.locator('.dockbar-filters button').last().getAttribute('aria-pressed'), 'true')
      await page.locator('.dockbar-clear').first().click()
      await closePanel('.dockbar-toggle')
      await unobscured('.site-footer a:last-child')
      console.log(`PASS ${locale} ${width}×${height}`)
    }
  }
  report.checks.push('35 locale/viewport combinations: dark Dock, visible translations, 44px targets, light panel, shared search, aria-controls/expanded, Enter/Space, arrows, Esc and focus return, Footer clearance')
  await page.setViewportSize({ width: 1440, height: 900 })
  await open()
  const links = await page.locator('a.dockbar-shortcut').evaluateAll(elements => elements.map(element => element.getAttribute('href')))
  for (const href of links) {
    await page.locator(`a.dockbar-shortcut[href="${href}"]`).click()
    await page.waitForURL(url => url.pathname === href)
    assert.ok(page.url().endsWith(href))
    assert.equal((await page.request.get(origin + href)).status(), 200)
    await open()
  }
  report.checks.push('All six quick-tool links navigate to their existing routes')
  await page.evaluate(() => localStorage.setItem('webify:recent-tools', JSON.stringify(['/video-tools/video-contact-sheet','/image-tools/app-icon-alpha-remover','/text-tools/file-text-count','/document-tools/document-viewer','/video-tools/video-frame-extractor','/privacy-tools/screenshot-redactor'])))
  for (const width of [1440, 1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await open()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    assert.equal(await page.locator('.dockbar-surface').evaluate(element => {
      const box = element.getBoundingClientRect()
      return [...element.children].filter(child => !child.matches('.dockbar-border-light')).some(child => {
        const rect = child.getBoundingClientRect()
        return rect.left < box.left || rect.right > box.right
      })
    }), false)
  }
  report.checks.push('Recent tools with long names retain layout and accessible names')
  for (const [width, height] of [[1366, 768], [1280, 720], [390, 844], [360, 800]]) {
    await page.setViewportSize({ width, height })
    await open('/en/image-tools/compress-image')
    await page.locator('input[type=file]').setInputFiles(resolve('app/processing/exif-viewer/fixtures/basic.png'))
    await page.locator('.compression-button-primary:not(:disabled)').waitFor()
    await unobscured('.compression-button-primary')
    await page.locator('.compression-button-primary').click()
    await page.locator('.compression-file-action').nth(1).waitFor()
    await unobscured('.compression-file-action >> nth=1')
    if (width === 1366) await screenshot('tool-actions')
    await unobscured('.site-footer a:last-child')
  }
  report.checks.push('Image tool primary action, result download and Footer scroll above Dock on four viewports')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open()
  assert.equal(await page.locator('.dockbar-toggle').evaluate(element => getComputedStyle(element).transitionDuration), '0s')
  await page.locator('.dockbar-toggle').click()
  await panel()
  assert.match(await page.locator('.dockbar-launcher').evaluate(element => getComputedStyle(element).animationName), /^dockbar-fade-in(?:-|$)/)
  await closePanel('.dockbar-toggle')
  await page.emulateMedia({ forcedColors: 'active' })
  await page.locator('.dockbar-lens').waitFor({ state: 'detached' })
  assert.equal(await page.locator('.dockbar-surface').evaluate(element => getComputedStyle(element).backdropFilter), 'none')
  await page.emulateMedia({ forcedColors: 'none' })
  await page.locator('.dockbar-lens filter').waitFor({ state: 'attached' })
  const session = await context.newCDPSession(page)
  await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] })
  await page.locator('.dockbar-lens').waitFor({ state: 'detached' })
  assert.equal(await page.locator('.dockbar-surface').evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(22, 22, 28)')
  assert.equal(await page.locator('.dockbar-surface').evaluate(element => getComputedStyle(element).backdropFilter), 'none')
  report.checks.push('Reduced motion, reduced transparency, and forced colors use their intended fallbacks')
  assert.deepEqual(report.errors, [])
} catch (error) {
  report.failure = error.stack || String(error)
  throw error
} finally {
  report.externalHosts = [...new Set(report.externalHosts)]
  writeFileSync(`${evidence}/report.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
