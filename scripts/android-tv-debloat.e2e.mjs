import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { chromium } from 'playwright-core'
import { supportedLocales } from '../app/config/locales.ts'
import { androidTvDebloatCopy } from '../app/i18n/android-tv-debloat.ts'
import { fill } from '../app/i18n/translate.ts'

const origin = new URL(process.argv[2] ?? 'http://localhost:3001').origin
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-android-tv-debloat')
const slug = '/android-tv-debloat'
const widths = [1440, 768, 390, 320]
const privatePackage = 'com.webifytest.private_canary'
const longPackage = `com.vendor.${'LongPackageName'.repeat(14)}`
const televisionIp = '192.0.2.157'
const low = 'com.google.android.youtube.tv'
const high = 'com.google.android.gms'
const critical = 'com.android.systemui'
const caution = 'com.google.android.apps.mediashell'
const invalid = 'package:com.bad;<svg onload=alert(1)>'
const packages = [
  `package:${critical}`, ` package:${low} `, '', `package:${low}`, 'List of devices attached',
  invalid, `package:${high}`, `package:${privatePackage}`, `package:${longPackage}`, `package:${caution}`,
].join('\n')
const en = androidTvDebloatCopy.en.ui
const report = { origin, browser: '', ssr: [], matrix: [], storyLayouts: [], passed: [], requests: [], staticAssetRequests: [], errors: [], screenshots: [] }

await mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', timeout: 30_000 })
report.browser = `Google Chrome ${browser.version()}`
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce', colorScheme: 'light' })
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })
const page = await context.newPage()
page.setDefaultTimeout(12_000)

let monitorTool = true
await context.route('**/*', (route) => {
  const url = new URL(route.request().url())
  if (url.origin !== origin) return route.fulfill({ contentType: 'application/javascript', body: '' })
  if (!monitorTool && url.pathname === '/api/tool-stats') return route.fulfill({ json: {} })
  return route.continue()
})
page.on('request', (request) => {
  if (!/^https?:/.test(request.url())) return
  const { origin: host, pathname } = new URL(request.url())
  const containsInput = [privatePackage, televisionIp].some(marker => `${request.url()} ${request.postData()}`.includes(marker))
  const localIconAsset = host === origin && pathname === '/api/_nuxt_icon/lucide.json' && /\?icons=[A-Za-z0-9%,_-]+$/.test(request.url())
  if (monitorTool && !containsInput && request.method() === 'GET' && localIconAsset) {
    if (!report.staticAssetRequests.includes(request.url())) report.staticAssetRequests.push(request.url())
    return
  }
  if (containsInput || (monitorTool && (host !== origin || pathname.startsWith('/api/') || request.method() !== 'GET'))) {
    report.requests.push({ method: request.method(), url: request.url(), containsInput })
  }
})
page.on('websocket', (socket) => {
  if (monitorTool && new URL(socket.url().replace(/^ws/, 'http')).origin !== origin) report.requests.push({ method: 'WebSocket', url: socket.url() })
})
page.on('pageerror', error => report.errors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error' || /\[i18n\]|hydration.*mismatch/i.test(message.text())) report.errors.push(message.text())
})
page.on('response', (response) => {
  if (monitorTool && response.status() >= 400) report.errors.push(`HTTP ${response.status()} ${response.url()}`)
})

const workflow = () => page.locator('.tv-workflow')
const stage = key => page.locator(`[data-tv-stage="${key}"]:visible`)
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
const field = (name, scope = page) => scope.getByLabel(name, { exact: true })
const tab = (name, scope) => scope.getByRole('tab', { name, exact: true })
const row = name => stage('review').locator(`[data-tv-package="${name}"]`)
const count = key => stage('review').locator(`[data-tv-count="${key}"]`)
const toggle = name => row(name).getByRole('checkbox')
const commands = () => stage('setup').locator('[data-tv-command]:visible').allTextContents()
const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
const newline = text => text.replace(/\r\n/g, '\n')

async function hydrate() {
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
}

async function open(path) {
  const response = await page.goto(new URL(path, origin).href, { waitUntil: 'domcontentloaded' })
  assert.equal(response.status(), 200, path)
  await hydrate()
}

async function screenshot(name) {
  const path = join(evidence, `${name}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  report.screenshots.push(path)
}

async function layout(code, width, key, mode = 'light') {
  const result = await stage(key).evaluate((element) => {
    const box = element.getBoundingClientRect()
    const workspace = element.closest('.tv-workspace')
    const controls = [...element.querySelectorAll('button, input, textarea, summary')].filter(node => node.getClientRects().length)
    const labels = [...element.querySelectorAll('[data-slot="label"], [data-slot="value"], .tv-package-name')]
      .filter(node => node.getClientRects().length && node.clientWidth > 0)
    return {
      overflow: Math.max(document.documentElement.scrollWidth - innerWidth, workspace.scrollWidth - workspace.clientWidth),
      controlsOutside: controls.filter(node => {
        const bounds = node.getBoundingClientRect()
        return bounds.left < box.left - 1 || bounds.right > box.right + 1
      }).map(node => node.textContent.trim()),
      clippedLabels: labels.filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.textContent.trim()),
      background: getComputedStyle(workspace).backgroundColor,
      width: workspace.getBoundingClientRect().width,
    }
  })
  const label = `${code}/${width}/${key}/${mode}`
  assert.ok(result.overflow <= 1, `${label} overflow = ${result.overflow}`)
  assert.deepEqual(result.controlsOutside, [], `${label} controls inside the workspace`)
  assert.deepEqual(result.clippedLabels, [], `${label} labels are readable`)
  assert.ok(result.width <= 960, `${label} workspace uses the shared page width`)
  report.matrix.push({ code, width, stage: key, mode, ...result })
  return result
}

async function checkStoryLayout(code, width) {
  const story = page.locator('main .tool-story')
  const colors = []
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme })
    const metrics = await story.evaluate((element) => {
      const parts = [...element.querySelectorAll('.tool-story-brand, h2, p, footer span')]
      const readable = parts.every((part) => {
        part.scrollIntoView({ block: 'center', behavior: 'instant' })
        const { left, right, top, height } = part.getBoundingClientRect()
        const middle = document.elementFromPoint((left + right) / 2, top + height / 2)
        return left >= 0 && right <= innerWidth + 1 && part.contains(middle)
      })
      return {
        readable,
        overflow: element.scrollWidth - element.clientWidth,
        background: getComputedStyle(element).backgroundColor,
        text: getComputedStyle(element.querySelector('p')).color,
        credit: getComputedStyle(element.querySelector('footer')).color,
      }
    })
    assert.ok(metrics.readable && metrics.overflow <= 1, `${code}/${width}/${colorScheme} story and byline are readable`)
    colors.push([metrics.background, metrics.text, metrics.credit])
    report.storyLayouts.push({ code, width, colorScheme, ...metrics })
    if ((code === 'en' && width === 1440) || (code === 'zh-cn' && width === 320)) {
      const path = join(evidence, `story-${code}-${width}-${colorScheme}.png`)
      const clip = await story.evaluate((element) => {
        const { left, top, width, height } = element.getBoundingClientRect()
        return { x: left + scrollX, y: top + scrollY, width, height }
      })
      await page.screenshot({ path, clip, fullPage: true, animations: 'disabled', style: '.tools-layout > header, .dockbar, #nuxt-devtools-container { visibility: hidden !important; }' })
      report.screenshots.push(path)
    }
  }
  assert.ok(colors[0].every((color, i) => color !== colors[1][i]), `${code}/${width} story colors follow the theme`)
  await page.emulateMedia({ colorScheme: 'light' })
}

async function verifySsr({ code, htmlLang, ogLocale }) {
  const copy = androidTvDebloatCopy[code]
  const path = `/${code}${slug}`
  const response = await fetch(new URL(path, origin), { redirect: 'manual', signal: AbortSignal.timeout(30_000) })
  assert.equal(response.status, 200)
  const dom = new JSDOM(await response.text())
  try {
    const { document } = dom.window
    assert.equal(document.documentElement.lang, htmlLang)
    assert.equal(document.title, copy.seoTitle)
    assert.equal(document.querySelector('meta[name="description"]').content, copy.seoDescription)
    assert.equal(document.querySelector('meta[property="og:locale"]').content, ogLocale)
    assert.equal(document.querySelector('meta[name="robots"]').content, 'index, follow')
    assert.deepEqual([...document.querySelectorAll('main h1')].map(node => node.textContent), [copy.name])
    const canonical = new URL(document.querySelector('link[rel="canonical"]').href)
    assert.equal(canonical.pathname, path)
    assert.equal(document.querySelector('meta[property="og:url"]').content, canonical.href)
    for (const language of supportedLocales) {
      const alternate = document.querySelector(`link[rel="alternate"][hreflang="${language.htmlLang}"]`)
      assert.equal(alternate.href, new URL(`/${language.code}${slug}`, canonical).href)
    }
    const nodes = [...document.querySelectorAll('script[type="application/ld+json"]')].map(node => JSON.parse(node.textContent))
    const application = nodes.find(node => node['@type'] === 'WebApplication')
    const faq = nodes.find(node => node['@type'] === 'FAQPage')
    assert.equal(application.url, canonical.href)
    assert.equal(application.name, copy.name)
    assert.equal(faq.inLanguage, htmlLang)
    assert.deepEqual(faq.mainEntity.map(item => [item.name, item.acceptedAnswer.text]), Object.values(copy.content.faq).map(item => [item.question, item.answer]))
    const displayedFacts = Object.entries(copy.facts).filter(([key]) => key !== 'how').map(([, value]) => value)
    assert.equal(document.querySelector('[data-tool-fact="how"]'), null, 'The detailed guide supplies the steps')
    for (const value of [...displayedFacts, ...Object.values(copy.content.sections).flatMap(item => [item.title, item.body])]) {
      assert.ok(document.querySelector('main').textContent.includes(value), `${code} SSR copy`)
    }
    const story = document.querySelector('.tv-workspace + .tool-story')
    assert.ok(story, `${code} story follows the workspace in the initial HTML`)
    assert.ok(story.compareDocumentPosition(document.getElementById('tv-guide-title')) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING)
    assert.equal(document.querySelectorAll('main .tool-story').length, 1)
    assert.equal(story.querySelector('.tool-story-brand').textContent.trim(), 'ONE TOOL, ONE STORY')
    const heading = story.querySelector('h2')
    assert.equal(document.getElementById(story.getAttribute('aria-labelledby')), heading)
    if (code === 'en') assert.equal(heading.textContent, 'Why we built this tool')
    const paragraphs = [...story.querySelectorAll('.tool-story-body p')].map(p => p.textContent)
    assert.equal(paragraphs.length, 6)
    assert.deepEqual(paragraphs, copy.story.paragraphs)
    assert.equal(story.querySelector('footer').textContent.trim(), copy.story.author)
    assert.equal(story.querySelector('a'), null)
    report.ssr.push({ code, canonical: canonical.href, faq: faq.mainEntity.length, heading: heading.textContent, paragraphs: paragraphs.length, author: copy.story.author })
  }
  finally {
    dom.window.close()
  }
}

async function chooseRisk(copy, risk) {
  const filter = stage('review').getByRole('combobox', { name: copy.review.filter })
  await filter.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await filter.click()
  const options = page.getByRole('listbox')
  const bounds = await options.boundingBox()
  assert.ok(bounds && bounds.x >= -1 && bounds.x + bounds.width <= page.viewportSize().width + 1, 'risk menu fits the viewport')
  await options.getByRole('option', { name: risk, exact: true }).click()
  await options.waitFor({ state: 'hidden' })
}

async function downloaded(label, extension, operation) {
  const [download] = await Promise.all([page.waitForEvent('download'), button(label, stage('scripts')).click()])
  assert.equal(download.suggestedFilename(), `android-tv-${operation}.${extension}`)
  return readFile(await download.path(), 'utf8')
}

try {
  await open(`/en${slug}`)
  assert.equal(await stage('setup').getByRole('link', { name: en.guide.download }).getAttribute('href'), 'https://developer.android.com/tools/releases/platform-tools')
  assert.deepEqual(await commands(), ['.\\adb.exe version'])
  for (const name of ['macOS', 'Linux']) {
    await tab(name, stage('setup')).click()
    assert.deepEqual(await commands(), ['./adb version'])
  }
  await field(en.locations.path, stage('setup')).check()
  assert.deepEqual(await commands(), ['adb version'])
  await button(fill(en.copyCommand, { label: en.guide.version }), stage('setup')).click()
  assert.equal(await clipboard(), 'adb version')
  await tab('Windows', stage('setup')).click()
  await field(en.locations.folder, stage('setup')).check()
  await button(en.next, stage('setup')).click()
  assert.ok(await stage('setup').getByText(en.guide.androidTvPath, { exact: true }).isVisible())
  assert.ok(await stage('setup').getByText(en.guide.googleTvPath, { exact: true }).isVisible())
  await button(en.next, stage('setup')).click()
  await field(en.guide.address, stage('setup')).fill('192.168.1.256&echo')
  await field(en.guide.pairPort, stage('setup')).fill('65536')
  await field(en.guide.connectPort, stage('setup')).fill('0')
  assert.deepEqual(await commands(), [])
  assert.ok(await stage('setup').getByText(en.guide.addressError, { exact: true }).isVisible())
  assert.equal(await stage('setup').getByText(en.guide.portError, { exact: true }).count(), 2)
  await field(en.guide.address, stage('setup')).fill(televisionIp)
  await field(en.guide.pairPort, stage('setup')).fill('39821')
  assert.deepEqual(await commands(), [`.\\adb.exe pair ${televisionIp}:39821`])
  await field(en.guide.connectPort, stage('setup')).fill('34141')
  assert.deepEqual(await commands(), [`.\\adb.exe pair ${televisionIp}:39821`, `.\\adb.exe connect ${televisionIp}:34141`])
  await button(fill(en.copyCommand, { label: en.guide.pairCommand }), stage('setup')).click()
  assert.equal(await clipboard(), `.\\adb.exe pair ${televisionIp}:39821`)
  assert.equal(await stage('setup').locator('input[type="text"]').count(), 3, 'does not collect the pairing code')
  await field(en.guide.address, stage('setup')).fill('2001:db8::2')
  assert.deepEqual(await commands(), ['.\\adb.exe pair "[2001:db8::2]:39821"', '.\\adb.exe connect "[2001:db8::2]:34141"'])
  await field(en.guide.address, stage('setup')).fill(televisionIp)
  await field(en.guide.methods.legacy, stage('setup')).check()
  assert.deepEqual(await commands(), [`.\\adb.exe connect ${televisionIp}:5555`])
  await stage('setup').getByText(en.guide.tcpip, { exact: true }).first().click()
  assert.ok((await commands()).includes('.\\adb.exe tcpip 5555'))
  await field(en.guide.methods.usb, stage('setup')).check()
  assert.deepEqual(await commands(), ['.\\adb.exe devices'])
  await button(en.next, stage('setup')).click()
  assert.deepEqual(await commands(), ['.\\adb.exe devices -l'])
  await stage('setup').getByText(en.guide.troubleshooting, { exact: true }).click()
  assert.ok(await stage('setup').getByText(en.guide.issues.isolation, { exact: true }).isVisible())
  await button(en.previous, stage('setup')).click()
  assert.deepEqual(await commands(), ['.\\adb.exe devices'])
  await button(en.next, stage('setup')).click()
  await button(en.next, stage('setup')).click()
  await stage('setup').getByText(en.guide.packageOptions, { exact: true }).click()
  assert.deepEqual(await commands(), ['.\\adb.exe shell pm list packages', '.\\adb.exe shell pm list packages -s', '.\\adb.exe shell pm list packages -3'])
  await button(en.next, stage('setup')).click()
  await button(en.guide.openImport, stage('setup')).click()
  report.passed.push('six ADB steps, three OS tabs, PATH, command clipboard, wireless IPv4/IPv6, legacy TCP, USB and errors')

  await button(en.import.analyze, stage('import')).click()
  assert.ok(await stage('import').getByRole('alert').getByText(en.import.empty).count())
  const editor = field(en.import.label, stage('import'))
  await editor.fill(invalid)
  await button(en.import.analyze, stage('import')).click()
  assert.ok(await stage('import').getByText(en.import.noPackages, { exact: true }).first().isVisible())
  await page.evaluate(value => navigator.clipboard.writeText(value), packages)
  await editor.click()
  await editor.press('ControlOrMeta+A')
  await editor.press('ControlOrMeta+V')
  assert.equal(await editor.inputValue(), packages)
  await button(en.import.analyze, stage('import')).click()
  assert.equal(await count('total').textContent(), '6')
  assert.equal(await count('known').textContent(), '4')
  assert.equal(await count('unknown').textContent(), '2')
  assert.equal(await count('selected').textContent(), '0')
  assert.ok(await toggle(critical).isDisabled())
  assert.equal(await row(privatePackage).locator('[data-tv-risk]').textContent(), en.risks.unknown)
  assert.equal(await row(low).locator('[data-tv-risk]').textContent(), en.risks.low)
  assert.equal(await row(caution).locator('[data-tv-risk]').textContent(), en.risks.caution)
  assert.equal(await row(high).locator('[data-tv-risk]').textContent(), en.risks.high)
  assert.match(await stage('review').innerText(), /Ignored 1 duplicate, 1 invalid and 1 unrelated/)
  assert.equal(await stage('review').locator('svg[onload]').count(), 0)
  await chooseRisk(en, en.risks.unknown)
  assert.deepEqual(await stage('review').locator('[data-tv-package]').evaluateAll(rows => rows.map(row => row.dataset.tvPackage)), [privatePackage, longPackage])
  await field(en.review.search, stage('review')).fill('unmatchable')
  assert.ok(await stage('review').getByText(en.review.empty).isVisible())
  await button('Clear filters', stage('review')).click()
  await toggle(low).check()
  await toggle(high).check()
  await toggle(privatePackage).check()
  await button(en.stages.setup, workflow()).click()
  assert.ok(await button(en.guide.openImport, stage('setup')).isVisible())
  await button(en.stages.review, workflow()).click()
  assert.equal(await count('selected').textContent(), '3')
  await button(en.review.continue, stage('review')).click()
  const scripts = stage('scripts')
  const disableButton = button(en.scripts.downloadDisable, scripts)
  assert.ok(await disableButton.isDisabled())
  assert.ok(await button(en.scripts.copyDisable, scripts).isDisabled())
  assert.ok(await button(en.scripts.downloadRestore, scripts).isEnabled())
  assert.equal(await scripts.locator('[data-tv-script="disable"]').count(), 0)
  const restoreBat = await downloaded(en.scripts.downloadRestore, 'bat', 'restore')
  assert.match(restoreBat, /^@echo off\r\n/)
  await field(en.scripts.confirmHigh, scripts).check()
  assert.ok(await disableButton.isDisabled())
  await field(en.scripts.confirmUnknown, scripts).check()
  const disableBat = await downloaded(en.scripts.downloadDisable, 'bat', 'disable')
  await button(en.scripts.copyDisable, scripts).click()
  assert.equal(newline(await clipboard()), newline(disableBat))
  await button(en.scripts.copyRestore, scripts).click()
  assert.equal(newline(await clipboard()), newline(restoreBat))
  const pairs = [low, high, privatePackage]
  assert.deepEqual([...disableBat.matchAll(/\.\\adb\.exe shell pm disable-user --user 0 ([^\r\n]+)/g)].map(match => match[1]), pairs)
  assert.deepEqual([...restoreBat.matchAll(/\.\\adb\.exe shell pm enable --user 0 ([^\r\n]+)/g)].map(match => match[1]), pairs)
  assert.doesNotMatch(disableBat + restoreBat, /systemui|uninstall|bad;|<svg/)
  await tab('Linux', scripts).click()
  const disableSh = await downloaded(en.scripts.downloadDisable, 'sh', 'disable')
  const restoreSh = await downloaded(en.scripts.downloadRestore, 'sh', 'restore')
  assert.equal(disableSh, `#!/bin/sh\nset -e\n${pairs.map(name => `./adb shell pm disable-user --user 0 ${name}`).join('\n')}\n`)
  assert.equal(restoreSh, `#!/bin/sh\nstatus=0\n${pairs.map(name => `./adb shell pm enable --user 0 ${name} || status=1`).join('\n')}\nexit "$status"\n`)
  await tab('macOS', scripts).click()
  await field(en.locations.path, scripts).check()
  await scripts.getByText(en.scripts.previewDisable, { exact: true }).click()
  assert.match(await scripts.locator('[data-tv-script="disable"]').textContent(), /\nadb shell pm disable-user/)
  await button(en.stages.review, workflow()).click()
  await toggle(caution).check()
  await button(en.review.continue, stage('review')).click()
  assert.ok(await disableButton.isDisabled(), 'changing the selection clears both confirmations')
  await button(en.stages.import, workflow()).click()
  await field(en.import.label, stage('import')).fill(`package:${low}`)
  assert.ok(await button(en.stages.scripts, workflow()).isDisabled(), 'editing the import prevents stale exports')
  await button(en.import.analyze, stage('import')).click()
  assert.equal(await count('selected').textContent(), '0')
  await button(en.stages.import, workflow()).click()
  await editor.fill(Array.from({ length: 27 }, (_, index) => `package:com.example.app${index}`).join('\n'))
  await button(en.import.analyze, stage('import')).click()
  assert.equal(await stage('review').locator('[data-tv-package]').count(), 24)
  await button(en.next, stage('review')).click()
  assert.equal(await stage('review').locator('[data-tv-package]').count(), 3)
  report.passed.push('pasted text, failure recovery, duplicates, risk and search filters, protection, pagination, paired script downloads, clipboard and stale selection reset')

  for (const locale of supportedLocales) {
    const copy = androidTvDebloatCopy[locale.code].ui
    await verifySsr(locale)
    for (const width of widths) {
      await page.setViewportSize({ width, height: width >= 768 ? 960 : 844 })
      await open(`/${locale.code}${slug}`)
      assert.ok(await stage('setup').getByText(copy.guide.install, { exact: true }).isVisible())
      await layout(locale.code, width, 'setup')
      if (locale.code === 'en') await screenshot(`en-${width}-setup`)
      await checkStoryLayout(locale.code, width)
      await button(copy.next, stage('setup')).click()
      await button(copy.next, stage('setup')).click()
      await field(copy.guide.address, stage('setup')).fill('999.1.1.1')
      assert.ok(await stage('setup').getByText(copy.guide.addressError, { exact: true }).isVisible())
      await field(copy.guide.address, stage('setup')).fill(televisionIp)
      await field(copy.guide.pairPort, stage('setup')).fill('34111')
      await field(copy.guide.connectPort, stage('setup')).fill('34222')
      await layout(locale.code, width, 'setup')
      await button(copy.skip).click()
      await field(copy.import.label, stage('import')).fill(invalid)
      await button(copy.import.analyze, stage('import')).click()
      assert.ok(await stage('import').getByText(copy.import.noPackages, { exact: true }).first().isVisible())
      await layout(locale.code, width, 'import')
      await field(copy.import.label, stage('import')).fill(packages)
      await button(copy.import.analyze, stage('import')).click()
      assert.equal(await row(critical).locator('[data-tv-risk]').textContent(), copy.risks.critical)
      await layout(locale.code, width, 'review')
      await chooseRisk(copy, copy.risks.high)
      await toggle(high).check()
      await button(copy.review.continue, stage('review')).click()
      assert.ok(await button(copy.scripts.downloadDisable, stage('scripts')).isDisabled())
      await field(copy.scripts.confirmHigh, stage('scripts')).check()
      assert.ok(await button(copy.scripts.downloadDisable, stage('scripts')).isEnabled())
      await stage('scripts').getByText(copy.scripts.previewDisable, { exact: true }).click()
      assert.match(await stage('scripts').locator('[data-tv-script="disable"]').textContent(), /disable-user/)
      const target = button(copy.scripts.downloadDisable, stage('scripts'))
      await target.click({ trial: true })
      await layout(locale.code, width, 'scripts')
      if (width === 320) await screenshot(`${locale.code}-${width}-export`)
    }
  }

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.setViewportSize({ width: 390, height: 844 })
  await open(`/en${slug}`)
  const dark = await layout('en', 390, 'setup', 'dark')
  assert.notEqual(dark.background, report.matrix.find(item => item.code === 'en' && item.stage === 'setup').background)
  await button(en.skip).click()
  await field(en.import.label, stage('import')).fill(packages)
  await button(en.import.analyze, stage('import')).click()
  await toggle(low).check()
  await layout('en', 390, 'review', 'dark')
  await screenshot('en-390-dark-review')
  await button(en.review.continue, stage('review')).click()
  await layout('en', 390, 'scripts', 'dark')
  await screenshot('en-390-dark-export')

  await page.emulateMedia({ colorScheme: 'light' })
  await page.setViewportSize({ width: 1440, height: 960 })
  await open(`/en${slug}`)
  await page.locator('header button[aria-label^="Language:"]').click()
  await page.getByRole('menuitem', { name: '日本語', exact: true }).click()
  await page.waitForURL(`**/ja${slug}`)
  assert.equal(await page.locator('main h1').textContent(), androidTvDebloatCopy.ja.name)
  assert.deepEqual(await page.locator('.tool-story-body p').allTextContents(), androidTvDebloatCopy.ja.story.paragraphs)
  assert.equal(await page.locator('.tool-story-credit').textContent(), androidTvDebloatCopy.ja.story.author)
  assert.deepEqual(report.requests, [], 'tool makes no processing API, telemetry or third-party requests and never transmits input')
  report.passed.push('five SSR languages, locale switching, four Chrome widths per language, dark mode and local-only traffic')

  monitorTool = false
  await open('/')
  const card = page.locator(`main a[href="/en${slug}"]`)
  await card.first().waitFor()
  await button('Others', page.locator('main')).click()
  assert.ok(await card.first().isVisible())
  await button('Image', page.locator('main')).click()
  assert.equal(await card.count(), 0)
  await open('/en/developer-tools')
  assert.ok(await page.locator(`main a[href="/en${slug}"]`).first().isVisible())
  await page.keyboard.press('ControlOrMeta+k')
  await page.locator('.dockbar-search input').fill('Android TV Debloat')
  await page.locator(`.dockbar-tool[href="/en${slug}"]`).waitFor()
  await page.keyboard.press('Escape')
  report.passed.push('home All and Others discovery, category listing and Dock command search')
  assert.deepEqual(report.errors, [], 'no console errors, network failures or hydration mismatches')
}
catch (error) {
  report.failure = error.stack
  if (!page.isClosed()) await screenshot('failure').catch(() => {})
  throw error
}
finally {
  await writeFile(join(evidence, 'chrome-report.json'), `${JSON.stringify(report, null, 2)}\n`)
  await browser.close()
}

console.log(`${report.browser}: ${report.passed.length} checks, ${report.matrix.length} workflow layouts, ${report.storyLayouts.length} story layouts, ${report.ssr.length} SSR locales`)
console.log(`Evidence: ${evidence}`)
