import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { basename, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, firefox, webkit } from 'playwright-core'
import { chromeOptions, closeBrowser, evidenceDirectory, localOrigin, openTestPage } from './lib/local-e2e.mjs'
import { decode } from 'fast-png'
import { supportedLocales } from '../app/config/locales.ts'
import { svgAnimationCopy } from '../app/i18n/svg-animation.ts'

const [address, artifactPath, engine = 'chrome', browserPath] = process.argv.slice(2)
const origin = localOrigin(address)
const outputDir = evidenceDirectory('svg-animation', artifactPath)
const toolPath = '/image-tools/svg-animation-presets'
const { en } = svgAnimationCopy
const viewports = [1440, 768, 390, 320]
const sentinel = 'SVG-ANIMATION-PRIVATE-TEST'
const presetIds = Object.keys(en.tool.content.effects)
const report = { engine, checks: [], responsive: [], requests: [], errors: [], devtoolsDiagnostics: [] }
const exported = new Map()
const hits = []
await mkdir(outputDir, { recursive: true })

async function save(name, data) {
  const path = resolve(outputDir, name)
  await writeFile(path, data)
  return path
}

const svg = artwork => `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="-24 -12 240 120">${artwork}</svg>`
const logoMarkup = svg('<rect id="logo" x="35" y="15" width="105" height="66" rx="12" fill="#2659da"/><circle cx="57" cy="36" r="8" fill="#ffd84d"/>')
const logo = await save(`${sentinel}-${'long-filename-'.repeat(9)}.svg`, logoMarkup)
const simple = await save('single-stroked-path.svg', svg('<path id="single" d="M10 10H110" stroke="#225588" fill="none"/>'))
const complex = await save('geometry.svg', svg(`
  <defs>
    <linearGradient id="base"><stop stop-color="#f06"/><stop offset="1" stop-color="#4361ee"/></linearGradient>
    <linearGradient id="paint" href="#base"/>
    <clipPath id="clip"><rect x="10" y="0" width="115" height="90" rx="8"/></clipPath>
    <mask id="mask"><rect x="-24" y="-12" width="240" height="120" fill="white"/></mask>
    <symbol id="mark" viewBox="0 0 12 12"><circle class="mark" cx="6" cy="6" r="4"/></symbol>
  </defs>
  <style>.paint{fill:url(#paint)} .stroke{stroke:#13225b;fill:none} .mark{fill:#ffc733}</style>
  <g id="group" transform="translate(12 3)">
    <rect id="background" class="paint" x="10" y="0" width="128" height="90" clip-path="url(#clip)" mask="url(#mask)"/>
    <path id="first" d="M10 10H100" fill="#e69200" stroke="#c10038"/>
    <path id="second" class="stroke" d="M10 22H65" pathLength="7"/>
    <line class="stroke" x1="20" y1="30" x2="50" y2="30"/>
    <circle class="stroke" cx="70" cy="39" r="8"/>
    <ellipse class="stroke" cx="70" cy="68" rx="12" ry="8"/>
    <rect class="stroke" x="25" y="47" width="22" height="20"/>
    <polyline class="stroke" points="6,44 17,56 23,45"/>
    <polygon class="stroke" points="83,56 104,47 96,67"/>
    <use href="#mark" x="130" y="60" width="15" height="15"/>
  </g>`))
const incompatible = await save('direct-child-selector.svg', svg('<style>svg > path{stroke:red;fill:none}</style><path id="direct" d="M5 5H50"/>'))
const invalid = await save('invalid.svg', '<svg xmlns="http://www.w3.org/2000/svg"><path></svg>')
const dtd = await save('doctype.svg', `<!DOCTYPE svg>${logoMarkup}`)
const dense = await save('large-node-count.svg', svg('<rect width="1" height="1"/>'.repeat(2000)))
const cyclic = await save('cyclic-use.svg', svg('<defs><g id="loop"><use href="#loop"/></g></defs><use href="#loop"/>'))
const oversized = await save('too-large.svg', `${logoMarkup}${' '.repeat(1024 * 1024)}`)
const utf16 = await save('utf16.svg', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(logoMarkup, 'utf16le')]))
const wrongType = await save('not-svg.txt', logoMarkup)

const server = createServer((request, response) => {
  hits.push(request.url)
  const item = exported.get(request.url)
  if (!item) { response.writeHead(404).end(); return }
  response.writeHead(200, { 'Content-Type': item.type, 'Cache-Control': 'no-store' }).end(item.data)
})
function hostileFixture(fixtureOrigin) {
  return save('unsafe-content.svg', `<?xml-stylesheet href="${fixtureOrigin}/untrusted.css" type="text/css"?>
${svg(`
  <script>document.documentElement.dataset.scriptRan = "yes"</script>
  <foreignObject width="50" height="50"><div xmlns="http://www.w3.org/1999/xhtml">Unsupported HTML</div></foreignObject>
  <style>@import "${fixtureOrigin}/untrusted.css";
    @font-face{font-family:remote;src:url("${fixtureOrigin}/untrusted-font")}
    @keyframes previous{to{opacity:0}} .safe{animation:previous 1ms infinite;fill:#123abc}
  </style>
  <rect id="safe" class="safe" width="120" height="60" onclick="document.documentElement.dataset.eventRan = 'yes'">
    <animate attributeName="opacity" to="0" dur="1s"/>
  </rect>
  <image href="${fixtureOrigin}/untrusted-image" width="20" height="20"/>
  <use href="${fixtureOrigin}/untrusted-use#rect"/>
  <a href="javascript:void(0)"><text x="5" y="92">${sentinel} &lt;script&gt;</text></a>
  <path d="M0 0L9 9" stroke="url(${fixtureOrigin}/untrusted-paint)" />
`)}`)
}

function launch() {
  // Firefox uses the browser preference for SVGs embedded via <img>, even
  // when the page emulates no-preference. Test reduced motion separately below.
  if (engine === 'firefox') return firefox.launch({ firefoxUserPrefs: { 'ui.prefersReducedMotion': 0 } })
  if (engine === 'webkit') return webkit.launch()
  if (engine === 'edge' && !browserPath) return chromium.launch({ channel: 'msedge', args: chromeOptions().args })
  return chromium.launch(chromeOptions(browserPath))
}

async function setup() {
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  try {
    const fixtureOrigin = 'http://127.0.0.1:' + server.address().port
    const hostile = await hostileFixture(fixtureOrigin)
    const session = await openTestPage(origin, { viewport: { width: 1440, height: 900 }, acceptDownloads: true }, async context => {
      if (engine === 'chrome') await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })
      await context.route('https://www.googletagmanager.com/**', route => route.fulfill({ contentType: 'text/javascript', body: '' }))
    }, launch)
    return { fixtureOrigin, hostile, ...session }
  }
  catch (error) {
    await shutdown()
    throw error
  }
}

function shutdown() {
  return new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
    server.closeAllConnections()
  })
}

const { fixtureOrigin, hostile, browser, context, page } = await setup()
report.version = browser.version()
page.setDefaultTimeout(9000)
page.on('pageerror', error => report.errors.push(error.message))
page.on('console', (message) => {
  if (message.type() !== 'error') return
  const text = message.text()
  if (message.location().url.includes('@vue/devtools-kit') && text.startsWith("Blocked script execution in 'about:srcdoc'")) {
    report.devtoolsDiagnostics.push(text)
  }
  else report.errors.push(text)
})
const manifests = new Set()
page.on('response', response => {
  if (response.ok() && response.url().startsWith(origin + '/_nuxt/builds/meta/')) manifests.add(response.url())
})
const requests = []
context.on('request', request => requests.push({ url: request.url(), method: request.method(), body: request.postData() }))

const picker = () => page.locator('.svg-animation-entry input[type="file"]')
const button = name => page.getByRole('button', { name, exact: true })
const stage = () => page.locator('.svg-animation-stage')
async function selectEffect(id) {
  const radio = page.getByRole('radio', { name: en.tool.content.effects[id].name, exact: true })
  await page.locator('.svg-animation-presets label').filter({ has: radio }).click()
  assert.ok(await radio.isChecked())
}
async function screenshot(name) {
  await page.addStyleTag({ content: '#nuxt-devtools-container, nuxt-devtools-frame, nuxt-devtools-inspect-panel { display:none !important }' })
  const path = resolve(outputDir, `${name}.png`)
  if (name.startsWith('workspace-')) await page.locator('.svg-animation-workspace').screenshot({ path })
  else await page.screenshot({ path, fullPage: name === 'failure' })
}

async function open(path) {
  assert.equal((await page.goto(`${origin}${path}`)).status(), 200)
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
}

async function ready(copy = en) {
  await page.getByText(copy.ui.ready, { exact: true }).waitFor({ state: 'attached' })
  await page.waitForFunction(() => document.querySelector('.svg-animation-stage')?.contentDocument?.querySelector('#art > svg'))
}

function frameAttribute(selector, name) {
  return stage().evaluate((frame, { selector, name }) => frame.contentDocument.querySelector(selector).getAttribute(name), { selector, name })
}

function frameStyle(selector, name) {
  return stage().evaluate((frame, { selector, name }) => frame.contentWindow.getComputedStyle(frame.contentDocument.querySelector(selector))[name], { selector, name })
}

async function replace(path, copy = en) {
  if (!(await picker().count())) await page.locator('.svg-animation-source button').first().click()
  await picker().setInputFiles(path)
  await page.locator('.svg-animation-entry').waitFor({ state: 'hidden' })
  await ready(copy)
  assert.equal(await page.locator('.svg-animation-filename').textContent(), basename(path))
}

async function download(label, name) {
  const [actual] = await Promise.all([page.waitForEvent('download'), button(label).click()])
  assert.match(actual.suggestedFilename(), /-animated\.(svg|css|html)$/)
  const path = resolve(outputDir, name ?? actual.suggestedFilename())
  await actual.saveAs(path)
  return { path, data: await readFile(path, 'utf8') }
}

async function animationState() {
  return stage().evaluate(frame => frame.contentDocument.getAnimations().map(animation => {
    const style = frame.contentWindow.getComputedStyle(animation.effect.target)
    const { duration, delay, iterations, direction } = animation.effect.getTiming()
    return { name: animation.animationName, time: animation.currentTime, state: animation.playState, duration, delay, iterations, direction, easing: style.animationTimingFunction }
  }))
}

async function sampleMovement(id) {
  return stage().evaluate(async (frame, preset) => {
    const document = frame.contentDocument
    const animations = document.getAnimations()
    const selected = animations.find(animation => animation.animationName.endsWith(`-${preset}`))
    if (!selected) return []
    for (const animation of animations) animation.pause()
    await Promise.all(animations.map(animation => animation.ready))
    const property = preset === 'draw' ? 'strokeDashoffset' : preset === 'fade' ? 'opacity' : 'transform'
    return [0, 330, 720, 1000, 1450].map(time => {
      for (const animation of animations) animation.currentTime = time
      return document.defaultView.getComputedStyle(selected.effect.target)[property]
    })
  }, id)
}

async function verifyDownloaded(svgFile, htmlFile, cssFile) {
  assert.match(svgFile.data, /viewBox="-24 -12 240 120"/)
  assert.match(svgFile.data, /width="240" height="120"/)
  assert.match(svgFile.data, /prefers-reduced-motion/)
  assert.match(htmlFile.data, /^<!doctype html>/)
  assert.ok(cssFile.data.includes('@keyframes'))
  // Only the exported documents go offline. The Nuxt page keeps its own network.
  const offline = await browser.newContext({ offline: engine !== 'webkit', serviceWorkers: 'block' })
  const unexpected = []
  try {
    const disk = await offline.newPage()
    disk.on('pageerror', error => report.errors.push(error.message))
    offline.on('request', request => {
      if (!request.isNavigationRequest() || !request.url().startsWith('file:')) unexpected.push(request.url())
    })
    await offline.route(/^https?:/, route => route.abort())
    for (const file of [svgFile, htmlFile]) {
      await disk.goto(pathToFileURL(file.path).href)
      if (engine !== 'webkit') assert.equal(await disk.evaluate(() => navigator.onLine), false)
      await disk.waitForFunction(() => document.getAnimations().some(animation => animation.playState === 'running'))
      assert.equal(await disk.evaluate(() => document.getAnimations().some(animation => animation.playState === 'running')), true, basename(file.path) + ' runs from disk')
    }
    await disk.emulateMedia({ reducedMotion: 'reduce' })
    await disk.reload()
    assert.equal(await disk.evaluate(() => document.getAnimations().length), 0)
    assert.deepEqual(unexpected, [])
  }
  finally { await offline.close() }
  const standalone = await context.newPage()
  standalone.on('pageerror', error => report.errors.push(error.message))
  standalone.on('request', request => {
    if (!request.isNavigationRequest()) unexpected.push(request.url())
  })
  exported.set('/embedded.svg', { type: 'image/svg+xml', data: svgFile.data })
  exported.set('/embedded.html', { type: 'text/html', data: '<!doctype html><img alt="Animated SVG" src="/embedded.svg">' })
  await standalone.emulateMedia({ reducedMotion: 'no-preference' })
  await standalone.goto(`${fixtureOrigin}/embedded.html`)
  await standalone.bringToFront()
  const image = standalone.getByAltText('Animated SVG')
  await image.evaluate(element => element.decode())
  const pixels = new Set()
  // Cover a full two-second fade after decode, sampling inside the blue
  // rectangle in CSS pixels regardless of the runner's display scale.
  for (let index = 0; index <= 10; index++) {
    if (index) await standalone.waitForTimeout(200)
    const imageData = decode(await image.screenshot({ scale: 'css' }))
    assert.deepEqual([imageData.width, imageData.height], [240, 120])
    const offset = (imageData.width * 62 + 90) * imageData.channels
    pixels.add([...imageData.data.slice(offset, offset + 3)].join(','))
  }
  report.embeddedPixelSamples = [...pixels]
  assert.ok(pixels.size > 1, 'SVG pixels change when loaded by an HTML image element')
  assert.ok(unexpected.every(url => url === `${fixtureOrigin}/embedded.svg`))
  await standalone.close()
}

try {
  const route = `/en${toolPath}`
  await open(route)
  const build = await page.evaluate(() => document.querySelector('#__nuxt').__vue_app__.$nuxt.$config.app.buildId)
  if (build && build !== 'dev') {
    const manifest = origin + '/_nuxt/builds/meta/' + build + '.json'
    await page.waitForFunction(url => performance.getEntriesByName(url).some(entry => entry.responseEnd > 0), manifest)
    assert.ok(manifests.has(manifest), 'Expected a successful Nuxt manifest response')
    report.manifest = manifest
  }
  assert.equal(await page.locator('h1').innerText(), en.tool.content.heading)
  assert.equal(await page.locator('head meta[name="description"]').getAttribute('content'), en.tool.seoDescription)
  const entry = await page.locator('.svg-animation-entry').boundingBox()
  assert.ok(entry.width <= 960 && Math.abs(entry.x - (1440 - entry.width) / 2) <= 2)
  if (engine === 'chrome') await screenshot('01-entry-1440')

  const [choose] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.file-picker-well').click()])
  await choose.setFiles(logo)
  await ready()
  assert.equal(await page.locator('.svg-animation-filename').innerText(), basename(logo))
  assert.match((await animationState())[0].name, /-fade$/)
  await button(en.ui.pause).click()
  // playState can change one frame before the pending pause commits.
  await page.waitForFunction(() => {
    const animation = document.querySelector('.svg-animation-stage')?.contentDocument?.getAnimations()[0]
    return animation?.playState === 'paused' && !animation.pending
  })
  const pausedAt = (await animationState())[0].time
  await page.waitForTimeout(100)
  assert.equal((await animationState())[0].time, pausedAt)
  await button(en.ui.play).click()
  await page.waitForFunction(time => document.querySelector('.svg-animation-stage')?.contentDocument?.getAnimations()[0]?.currentTime > time, pausedAt)
  assert.ok((await animationState())[0].time > pausedAt)
  await button(en.ui.replay).click()
  assert.ok((await animationState())[0].time < 200)
  await button(en.ui.reset).click()
  assert.deepEqual(await animationState(), [])
  const fitted = await stage().evaluate(frame => frame.contentDocument.querySelector('#art').style.transform)
  await button(en.ui.actualSize).click()
  assert.equal(await stage().evaluate(frame => frame.contentDocument.querySelector('#art').style.transform), 'scale(1)')
  await button(en.ui.fit).click()
  assert.equal(await stage().evaluate(frame => frame.contentDocument.querySelector('#art').style.transform), fitted)
  await button(en.ui.original).click()
  assert.deepEqual(await animationState(), [])
  await button(en.ui.animated).click()
  await button(en.ui.play).click()
  const svgFile = await download(en.ui.downloadSvg, 'independent-animated.svg')
  const htmlFile = await download(en.ui.downloadHtml, 'independent-animated.html')
  const cssFile = await download(en.ui.downloadCss, 'independent-animated.css')
  await verifyDownloaded(svgFile, htmlFile, cssFile)
  report.checks.push('Native file chooser, fit, original and animated views, playback, reset, three exports, file:// offline, img playback, reduced-motion export')

  await replace(complex)
  assert.equal(await frameAttribute('#group', 'transform'), 'translate(12 3)')
  assert.match(await frameStyle('#background', 'fill'), /#paint/)
  for (const preset of presetIds) {
    await selectEffect(preset)
    assert.ok(new Set(await sampleMovement(preset)).size > 1, `${preset} changes computed artwork`)
  }
  await selectEffect('draw')
  const fill = await frameStyle('#first', 'fill')
  assert.equal(fill, 'rgb(230, 146, 0)')
  const dashLengths = await stage().evaluate(frame => {
    const document = frame.contentDocument
    return document.getAnimations().map(({ effect: { target } }) => {
      const lengthName = `--${target.classList.value.split(' ').find(name => name.endsWith('-outline'))}-length`
      return [target.id, Number(document.defaultView.getComputedStyle(target).getPropertyValue(lengthName))]
    })
  })
  assert.equal(dashLengths.length, 8)
  assert.deepEqual(dashLengths.slice(0, 2), [['first', 90], ['second', 7]])
  assert.ok(new Set(dashLengths.map(([, length]) => length)).size > 5)
  const beforeSettings = await stage().evaluateHandle(frame => frame.contentDocument.querySelector('#art > svg'))
  await page.locator('#svg-animation-duration').fill('3.7')
  await page.locator('#svg-animation-delay').fill('0.7')
  await page.locator('#svg-animation-easing').selectOption('ease-out')
  await page.locator('#svg-animation-iterations').selectOption('3')
  await page.locator('#svg-animation-direction').selectOption('alternate-reverse')
  const timing = (await animationState())[0]
  assert.deepEqual([timing.duration, timing.delay, timing.easing, timing.iterations, timing.direction], [3700, 700, 'ease-out', 3, 'alternate-reverse'])
  assert.equal(await stage().evaluate((frame, previous) => frame.contentDocument.querySelector('#art > svg') === previous, beforeSettings), true)
  await beforeSettings.dispose()
  const drawSvg = await download(en.ui.downloadSvg, 'draw-animated.svg')
  const drawHtml = await download(en.ui.downloadHtml, 'draw-animated.html')
  const drawCss = await download(en.ui.downloadCss, 'draw-animated.css')
  for (const file of [drawSvg, drawHtml, drawCss]) assert.match(file.data, /3\.7s ease-out 0\.7s 3 alternate-reverse both/)
  assert.match(drawSvg.data, /<linearGradient\b[^>]*id="base"/)
  assert.match(drawSvg.data, /clip-path="url\(#clip\)"/)
  assert.match(drawSvg.data, /mask="url\(#mask\)"/)
  assert.match(drawCss.data, /-length: 90;/)
  assert.match(drawCss.data, /-length: 7;/)
  exported.set('/draw.css', { type: 'text/css', data: drawCss.data })
  exported.set('/draw.html', {
    type: 'text/html',
    data: `<!doctype html><link rel="stylesheet" href="/draw.css">${drawSvg.data.replace(/<style>@keyframes[\s\S]*?<\/style>/, '')}`,
  })
  const cssPage = await context.newPage()
  await cssPage.goto(`${fixtureOrigin}/draw.html`)
  assert.equal(await cssPage.evaluate(() => document.getAnimations().length), 8)
  await cssPage.close()
  if (engine === 'chrome') {
    for (const [label, file] of [[en.ui.copyCss, drawCss], [en.ui.copyHtml, drawHtml]]) {
      await button(label).click()
      await page.getByText(en.ui.copied, { exact: true }).first().waitFor()
      await page.waitForFunction(async expected => await navigator.clipboard.readText() === expected, file.data)
    }
    await screenshot('02-draw-1440')
  }
  await button(en.ui.resetSettings).click()
  assert.equal(await page.locator('#svg-animation-duration').inputValue(), '2')
  assert.equal(await page.locator('#svg-animation-delay').inputValue(), '0')
  assert.equal(await page.locator('#svg-animation-direction').inputValue(), 'normal')
  report.checks.push('10 computed animations, static transforms, gradients and masks, 8 per-shape draw lengths, timing parity, separate CSS, clipboard in Chrome')

  await replace(hostile)
  await page.getByText(en.ui.cleaned, { exact: true }).waitFor()
  await stage().scrollIntoViewIfNeeded()
  const point = await stage().evaluate(frame => {
    const viewport = frame.getBoundingClientRect()
    const shape = frame.contentDocument.querySelector('#safe').getBoundingClientRect()
    return { x: viewport.x + shape.x + shape.width / 2, y: viewport.y + shape.y + shape.height / 2 }
  })
  await page.mouse.click(point.x, point.y)
  const safe = await download(en.ui.downloadSvg, 'sanitized-animated.svg')
  const safeHtml = await download(en.ui.downloadHtml, 'sanitized-animated.html')
  for (const file of [safe, safeHtml]) assert.doesNotMatch(file.data, /<script>|onclick=|<foreignObject|<animate|<image|<use|@import|@font-face|untrusted-|javascript:|xml-stylesheet/)
  assert.equal(await frameAttribute('svg', 'data-script-ran'), null)
  assert.equal(await frameAttribute('svg', 'data-event-ran'), null)
  assert.equal(await frameStyle('#safe', 'fill'), 'rgb(18, 58, 188)')
  const sanitizedPage = await context.newPage()
  for (const file of [safe, safeHtml]) {
    await sanitizedPage.goto(pathToFileURL(file.path).href)
    assert.equal(await sanitizedPage.locator('#safe').evaluate(element => getComputedStyle(element).fill), 'rgb(18, 58, 188)')
    assert.equal(await sanitizedPage.locator('svg').getAttribute('data-script-ran'), null)
  }
  await sanitizedPage.close()
  assert.ok(hits.every(path => !path.startsWith('/untrusted')))
  assert.ok(requests.every(({ url, body }) => !url.includes(sentinel) && !body?.includes(sentinel)))
  report.checks.push('Sandbox and downloaded-file checks: inert active content, sanitized colors, no untrusted resource requests or input canary in network traffic')

  if (engine === 'chrome') {
    const replaceButton = page.locator('.svg-animation-source button').first()
    await replaceButton.click()
    for (const [file, error] of [[invalid, 'invalid'], [dtd, 'unsupportedXml'], [dense, 'complex'], [cyclic, 'complex']]) {
      await picker().setInputFiles(file)
      await page.getByRole('alert').filter({ hasText: en.ui.errors[error] }).waitFor()
      assert.equal(await page.locator('.svg-animation-filename').innerText(), basename(hostile))
    }
    for (const [file, pickerState] of [[oversized, 'invalid'], [wrongType, 'invalid']]) {
      await picker().setInputFiles(file)
      assert.equal(await page.locator('.file-picker').getAttribute('data-state'), pickerState)
    }
    await replace(utf16)
    await replace(simple)
    await replace(simple)
    await replace(incompatible)
    await page.getByText(en.ui.wrapUnavailable, { exact: true }).waitFor()
    assert.equal(await button(en.ui.downloadSvg).isDisabled(), true)
    await selectEffect('draw')
    assert.ok(new Set(await sampleMovement('draw')).size > 1)
    const directHtml = await download(en.ui.downloadHtml, 'child-selector-animated.html')
    const independent = await context.newPage()
    await independent.goto(pathToFileURL(directHtml.path).href)
    assert.equal(await independent.locator('#direct').evaluate(element => getComputedStyle(element).stroke), 'rgb(255, 0, 0)')
    await independent.close()
    await replace(logo)
    await page.getByText(en.ui.drawUnavailable, { exact: true }).waitFor()
    assert.equal(await button(en.ui.downloadSvg).isDisabled(), true)
    await button(en.ui.remove).click()
    await page.locator('.svg-animation-stage').waitFor({ state: 'detached' })
    await button(en.ui.paste).click()
    await page.getByLabel(en.ui.code).fill(logoMarkup)
    await button(en.ui.load).click()
    await ready()
    assert.equal(await page.locator('.svg-animation-filename').innerText(), 'image.svg')
    await button(en.ui.remove).click()
    await button(en.ui.upload).click()
    await page.locator('.file-picker').evaluate((element, data) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([data], 'dropped.svg', { type: 'image/svg+xml' }))
      element.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }))
    }, await readFile(simple, 'utf8'))
    await ready()
    assert.equal(await page.locator('.svg-animation-filename').innerText(), 'dropped.svg')
    report.checks.push('Paste, drag-and-drop, same-file replacement, invalid input and recovery, file caps, UTF-16 BOM, incompatible selectors, fill-only Draw, remove')

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.getByText(en.ui.reducedMotion, { exact: true }).waitFor()
    assert.deepEqual(await animationState(), [])
    await button(en.ui.play).click()
    assert.ok((await animationState()).length)
    await page.emulateMedia({ reducedMotion: 'no-preference' })

    await open('/')
    const homeLink = `a[href="${route}"]`
    await page.locator(`main ${homeLink}`).first().waitFor()
    await page.locator('.home-filters button').filter({ hasText: /^Image$/ }).click()
    await page.locator(`main ${homeLink}`).first().waitFor()
    await open('/en/image-tools')
    await page.locator(`main ${homeLink}`).first().waitFor()
    await page.keyboard.press('Control+k')
    await page.locator('.dockbar-search input').fill('SVG Animation Presets')
    await page.locator(`.dockbar-tool-grid ${homeLink}`).click()
    await page.waitForURL(`${origin}${route}`)
    await page.getByRole('button', { name: 'Language: English', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Español', exact: true }).click()
    await page.waitForURL(`${origin}/es${toolPath}`)
    assert.equal(await page.locator('h1').innerText(), svgAnimationCopy.es.tool.content.heading)
    report.checks.push('Homepage, image filter, category, Dock search, and language switch')

    for (const { code } of supportedLocales) {
      const copy = svgAnimationCopy[code]
      for (const width of viewports) {
        await page.setViewportSize({ width, height: width < 640 ? 840 : 900 })
        await open(`/${code}${toolPath}`)
        assert.equal(await page.locator('h1').innerText(), copy.tool.content.heading)
        assert.equal(await page.locator('.svg-animation-faq').count(), 6)
        await page.getByText(copy.ui.privacy, { exact: true }).waitFor()
        const entry = await page.locator('.svg-animation-entry').boundingBox()
        assert.ok(entry.width <= 960 && Math.abs(entry.x - (width - entry.width) / 2) <= 2, `${code} ${width} centered input`)
        await page.evaluate(() => {
          const original = File.prototype.arrayBuffer
          File.prototype.arrayBuffer = async function () {
            await new Promise(resolve => setTimeout(resolve, 300))
            return original.call(this)
          }
        })
        const checkLayout = async (state) => {
          const status = await page.locator('main').evaluate((main) => {
            const workspace = main.querySelector('.svg-animation-workspace, .svg-animation-entry')
            const controls = [...workspace.querySelectorAll('button,select,label,[role="alert"],[role="status"]:not(.sr-only)')]
              .filter(element => element.getClientRects().length)
            return {
              overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
              clipped: controls.filter(element => {
                const box = element.getBoundingClientRect()
                return box.left < 0 || box.right > innerWidth + 1 || element.scrollWidth > element.clientWidth + 1
              }).map(element => element.textContent.trim()),
            }
          })
          assert.equal(status.overflow, false, `${code} ${width} ${state}`)
          assert.deepEqual(status.clipped, [], `${code} ${width} ${state}`)
        }
        await checkLayout('initial')
        await picker().setInputFiles(logo)
        await page.getByRole('status').filter({ hasText: copy.ui.reading }).waitFor()
        await checkLayout('reading')
        await page.locator('.svg-animation-entry-status button').click()
        await picker().setInputFiles(invalid)
        await page.getByRole('alert').filter({ hasText: copy.ui.errors.invalid }).waitFor()
        await checkLayout('error')
        await replace(logo, copy)
        await checkLayout('ready')
        const canReachExport = await button(copy.ui.downloadSvg).evaluate(element => {
          element.scrollIntoView({ block: 'center' })
          const box = element.getBoundingClientRect()
          const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
          return hit === element || element.contains(hit)
        })
        assert.equal(canReachExport, true, `${code} ${width} click target above Dock`)
        report.responsive.push({ code, width, states: ['initial', 'reading', 'error', 'ready'] })
        if (code === 'en' || (['ja', 'es'].includes(code) && width === 320)) await screenshot(`workspace-${code}-${width}`)
      }
    }
    report.checks.push('20 locale/viewport combinations, localized initial/reading/ready/error states, delayed-read cancellation and recovery')
  }
  report.requests = hits
  assert.deepEqual(report.errors, [])
  assert.ok(requests.every(({ url, method }) => method === 'GET' && (
    url.startsWith(`${origin}/`) || url.startsWith(`${fixtureOrigin}/`) || url.startsWith('https://www.googletagmanager.com/')
    || url.startsWith('file:') || url.startsWith('blob:')
  )), 'Only expected page assets and test fixtures are requested')
  await save('results.json', `${JSON.stringify(report, null, 2)}\n`)
  console.log(`${engine} ${report.version}: ${report.checks.length} groups passed, ${report.responsive.length} locale/viewport checks. Evidence: ${outputDir}`)
}
catch (error) {
  await screenshot('failure').catch(() => {})
  await save('failure.json', `${JSON.stringify({ ...report, url: page.url(), error: String(error), requests }, null, 2)}\n`)
  throw error
}
finally {
  try { await closeBrowser(browser) }
  finally { await shutdown() }
}
