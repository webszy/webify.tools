import assert from 'node:assert/strict'
import { constants } from 'node:fs'
import { access, chmod, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { supportedLocales } from '../../app/config/locales.ts'
import { tools } from '../../app/data/tools.ts'
import { en } from '../../app/i18n/en.ts'
import { pageCanonicalUrl } from '../../app/utils/locale-seo.ts'
import { createLab, origin, toolPath } from './local-session.mjs'

const fixture = JSON.parse(await readFile(new URL('./fixtures/compress-image.tool.json', import.meta.url), 'utf8'))
const tool = tools.find(item => item.id === 'compress-image')
const recipe = fixture.executionRecipe
assert.ok(tool.localOnly && tool.status === 'ready' && fixture.fixtureOnly)
assert.equal(fixture.toolId, tool.id)
assert.equal(fixture.name, en.tools[tool.id].name)
assert.equal(fixture.description, en.tools[tool.id].description)
assert.equal(fixture.category, tool.category)
assert.equal(fixture.canonicalToolUrl, pageCanonicalUrl('https://webify.tools', 'en', tool.url, true))
assert.equal(recipe.steps[0].path, toolPath)
assert.equal(recipe.toolId, tool.id)
assert.equal(recipe.version, '0.1.1-poc')
assert.equal(fixture.safetyConstraints.grantsPermissions, false)
assert.deepEqual(recipe.steps.map(step => step.action), [
  'navigate', 'wait_for', 'select_files', 'wait_for', 'set_parameter',
  'wait_for', 'click', 'wait_for', 'read_result', 'download',
])
assert.doesNotMatch(JSON.stringify(recipe), /https?:|file:|javascript:|data:|[\\`]|\/Users\/|\/tmp\/|eval\(/i)

const cache = fileURLToPath(new URL('../../.cache/mcp-phase15/', import.meta.url))
await mkdir(cache, { recursive: true })
const evidence = await mkdtemp(join(cache, 'sdk-'))
console.log(evidence)
const lab = await createLab()
const { normal, optimized, replacement, lossless, broken } = lab.files
const report = { browser: lab.browser.version(), recipeVersion: recipe.version, scenarios: [], matrix: [], passed: false }
const number = '#compression-quality-value'
const slider = '#compression-quality'
const output = '.transform-panel:last-child .compression-file-action'
const input = '.compression-picker input[type=file]'
const submit = 'form button[type=submit]:enabled'
const error = '.compression-error[role=alert], .file-picker[data-state=invalid]'
const dirty = '.compression-status:not(.compression-status-hidden)'
const cancel = '.compression-actions button[type=button]'
const compress = en.pages.compress

async function oneEach(scope, selectors) {
  for (const selector of selectors) assert.equal(await scope.locator(selector).count(), 1, selector)
}

async function open(trial, locale = 'en') {
  const address = `${origin}/${locale}${tool.url}`
  const response = await trial.page.goto(address, { waitUntil: 'domcontentloaded', timeout: 45000 })
  assert.equal(response.status(), 200)
  assert.equal(trial.page.url(), address)
  await trial.page.locator('.dockbar-border-light').waitFor({ state: 'attached', timeout: 30000 })
  trial.checkSession()
  const scope = trial.page.locator('.compression-tool')
  await oneEach(scope, recipe.steps[1].withinScope)
  assert.equal(await scope.locator(`${error}, ${output}`).count(), 0)
  assert.equal(await scope.locator(input).getAttribute('accept'), 'image/jpeg,image/png,image/webp')
  assert.equal(await scope.locator(input).getAttribute('multiple'), null)
  trial.scope = scope
}

async function checkQuality(scope, quality) {
  for (const selector of [number, slider]) {
    const control = scope.locator(selector)
    assert.equal(await control.inputValue(), String(quality))
    for (const [attribute, expected] of [['min', '40'], ['max', '100'], ['step', '1']]) {
      assert.equal(await control.getAttribute(attribute), expected)
    }
  }
}

async function setQuality(scope, quality) {
  assert.ok(Number.isInteger(quality) && quality >= 40 && quality <= 100)
  await scope.locator(number).fill(String(quality))
  await scope.locator(number).blur()
  await checkQuality(scope, quality)
}

async function select(trial, file, quality) {
  const { scope } = trial
  assert.equal(await scope.locator(output).count(), 0)
  await scope.locator(input).setInputFiles(await trial.input(file))
  await scope.locator(`${submit}, ${error}`).first().waitFor({ timeout: 40000 })
  assert.equal(await scope.locator(`${error}, ${output}`).count(), 0)
  await oneEach(scope, recipe.steps[3].withinScope)
  assert.ok(await scope.locator('.transform-panel:first-child h3').getAttribute('title') === file.name)
  if (file.mime === 'image/png') {
    assert.equal(quality, undefined)
    await oneEach(scope, ['.compression-lossless'])
    assert.equal(await scope.locator(`${number}, ${slider}`).count(), 0)
  }
  else {
    await checkQuality(scope, fixture.inputSchema.properties.quality.default)
    await setQuality(scope, quality)
  }
}

async function reset(trial) {
  await trial.scope.locator('.transform-panel:first-child .compression-file-action').click()
  await trial.scope.locator(input).waitFor({ state: 'attached' })
  await oneEach(trial.scope, recipe.steps[1].withinScope)
  assert.equal(await trial.scope.locator(`${output}, ${error}, .compression-preview`).count(), 0)
  await checkQuality(trial.scope, 82)
}

async function outcome(trial, file, quality) {
  const { scope } = trial
  trial.checkSession()
  await oneEach(scope, recipe.steps[7].withinScope)
  assert.equal(await scope.locator(`${error}, ${dirty}`).count(), 0)
  assert.ok(await scope.locator('.transform-panel:first-child h3').getAttribute('title') === file.name)
  if (file.mime !== 'image/png') await checkQuality(scope, quality)
  const saved = await scope.locator('.compression-file-savings').count()
  const fallback = await scope.locator('.compression-optimized').count()
  assert.equal(saved + fallback, 1)
  return fallback ? 'unchanged' : 'compressed'
}

async function finish(trial, file, quality) {
  await trial.scope.locator(`${output}, ${error}, ${input}, .transform-arrow[data-state=ready]`)
    .first().waitFor({ state: 'attached', timeout: 90000 })
  return outcome(trial, file, quality)
}

async function encode(trial, file, quality) {
  await select(trial, file, quality)
  await trial.scope.locator(submit).click()
  return finish(trial, file, quality)
}

async function download(trial) {
  trial.checkSession()
  const before = trial.downloads.length
  const [item] = await Promise.all([trial.page.waitForEvent('download'), trial.scope.locator(output).click()])
  assert.equal(trial.downloads.length, before + 1)
  return item
}

async function deliver(trial, file, quality) {
  const classification = await outcome(trial, file, quality)
  const item = await download(trial)
  const record = await lab.save(trial, item, file, classification)
  assert.equal(record.result.status, 'delivered')
  assert.equal(record.result.processingOutcome, file === optimized ? 'unchanged' : 'compressed')
  return record
}

function checkResult({ result }) {
  const { required, properties, then: success } = fixture.outputSchema
  assert.deepEqual(Object.keys(result).sort(), [...required].sort())
  assert.ok(result.originalPreserved)
  assert.equal(result.toolId, tool.id)
  for (const [key, rule] of Object.entries(properties)) {
    if (rule.enum) assert.ok(rule.enum.includes(result[key]))
    if (rule.type === 'boolean') assert.equal(typeof result[key], 'boolean')
    if (rule.minimum && result[key] !== null) assert.ok(Number.isInteger(result[key]) && result[key] >= rule.minimum)
  }
  if (result.status === 'delivered') {
    for (const [key, rule] of Object.entries(success.properties)) {
      if ('const' in rule) assert.equal(result[key], rule.const)
      if (rule.enum) assert.ok(rule.enum.includes(result[key]))
    }
    assert.ok(result.outputSizeBytes > 0)
  }
  else {
    assert.equal(result.outputCount, 0)
    assert.ok(!result.fileSaved && !result.outputVerified && result.outputSizeBytes === null)
  }
}

async function scenario(id, test) {
  const start = performance.now()
  const trial = await lab.session({ holdWorker: id === '05', acceptDownloads: id !== '09' })
  try {
    await open(trial)
    const record = await test(trial)
    checkResult(record)
    if (record.recovery) checkResult(record.recovery)
    trial.checkSession()
    const elapsedMs = Math.round(performance.now() - start)
    report.scenarios.push({ id, ...record, downloadEvents: trial.downloads.length, network: trial.network, elapsedMs })
    console.log(id, record.result.status, record.result.processingOutcome, record.result.outputSizeBytes)
  }
  finally { await trial.close() }
}

async function cases() {
  let reference
  await scenario('01', async trial => {
    await encode(trial, normal, 65)
    const record = await deliver(trial, normal, 65)
    reference = await readFile(join(trial.output, normal.compressed))
    return { ...record, quality: 65 }
  })

  await scenario('02', async trial => {
    await encode(trial, optimized, 100)
    const meta = await trial.scope.locator('.compression-file-meta').allTextContents()
    assert.equal(meta[0], meta[1])
    const preview = trial.scope.locator('.transform-panel:last-child .compression-preview')
    assert.equal(await preview.getAttribute('aria-label'), compress.previewOriginal.replace('{name}', optimized.name))
    const previewBytes = await preview.locator('img').evaluate(async image => Array.from(new Uint8Array(await (await fetch(image.src)).arrayBuffer())))
    assert.ok(Buffer.from(previewBytes).equals(optimized.data))
    const record = await deliver(trial, optimized, 100)
    assert.ok((await readFile(join(trial.output, optimized.name))).equals(optimized.data))
    await setQuality(trial.scope, 65)
    assert.ok(await trial.scope.locator(output).isDisabled())
    return { ...record, quality: 100, sameSuggestedName: true, byteIdentical: true, previewMatches: true }
  })

  await scenario('03', async trial => {
    const { scope, page } = trial
    await encode(trial, normal, 65)
    const preview = scope.locator('.transform-panel:last-child .compression-preview')
    const src = await preview.locator('img').getAttribute('src')
    const modalDownload = page.locator('.image-previewer-actions button')
    for (const draft of ['', '65.4', '065']) {
      await scope.locator(number).fill(draft)
      await scope.locator(number).blur()
      await checkQuality(scope, 65)
      assert.ok(await scope.locator(output).isEnabled())
    }
    await preview.click()
    const [saved] = await Promise.all([page.waitForEvent('download'), modalDownload.click()])
    assert.ok((await readFile(await saved.path())).equals(reference))
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await setQuality(scope, 73)
    await oneEach(scope, ['.transform-arrow[data-state=ready]', dirty, output])
    assert.equal((await scope.locator(dirty).innerText()).trim(), compress.settingsChanged)
    assert.equal(await preview.locator('img').getAttribute('src'), src)
    assert.ok(await scope.locator(output).isDisabled())
    await scope.locator(output).dispatchEvent('click')
    await preview.click()
    await modalDownload.waitFor()
    assert.ok(await modalDownload.isDisabled())
    assert.match(await page.locator('.image-previewer-info').innerText(), /Quality 65/)
    await modalDownload.dispatchEvent('click')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await scope.locator(slider).fill('65')
    await checkQuality(scope, 65)
    assert.ok(await scope.locator(output).isDisabled())
    await scope.locator(output).dispatchEvent('click')
    await page.waitForTimeout(150)
    assert.equal(trial.downloads.length, 1)
    const result = await lab.receipt(normal, 'stopped', 'stale_result', 'not_started')
    assert.equal((await readdir(trial.output)).length, 0)
    await setQuality(scope, 73)
    await scope.locator(submit).click()
    await finish(trial, normal, 73)
    const recovery = await deliver(trial, normal, 73)
    assert.ok(!(await readFile(join(trial.output, normal.compressed))).equals(reference))
    return { result, previousQuality: 65, currentQuality: 73, restoredStillStale: true, staleDownloads: 0, recovery }
  })

  await scenario('04', async trial => {
    await encode(trial, normal, 65)
    await reset(trial)
    assert.equal(trial.downloads.length, 0)
    const result = await lab.receipt(normal, 'stopped', 'input_replaced', 'compressed')
    await encode(trial, replacement, 55)
    const recovery = await deliver(trial, replacement, 55)
    return { result, oldResultRemoved: true, quality: 55, recovery }
  })

  await scenario('05', async trial => {
    const { scope } = trial
    await select(trial, lossless)
    await scope.locator(submit).click()
    await scope.locator('.compression-status-spinner').waitFor()
    assert.equal(trial.network.workerRequests, 1)
    await oneEach(scope, ['.transform-arrow[data-state=processing]', cancel])
    await scope.locator(cancel).click()
    trial.releaseWorker()
    await scope.locator(submit).waitFor()
    assert.equal((await scope.locator(dirty).innerText()).trim(), en.errors.compressionCancelledReady)
    assert.equal(await scope.locator(`${output}, ${error}, ${cancel}`).count(), 0)
    assert.equal(trial.downloads.length, 0)
    const result = await lab.receipt(lossless, 'cancelled', 'cancelled', 'cancelled')
    await scope.locator(submit).click()
    await finish(trial, lossless)
    const recovery = await deliver(trial, lossless)
    assert.ok(trial.network.wasmRequests > 0 && trial.downloads.length === 1)
    return { result, delayedLocalWorker: true, recovery }
  })

  await scenario('06', async trial => {
    const destination = join(trial.output, normal.compressed)
    const sentinel = Buffer.from('previous synthetic output')
    await writeFile(destination, sentinel, { flag: 'wx' })
    const classification = await encode(trial, normal, 65)
    const record = await lab.save(trial, await download(trial), normal, classification)
    assert.equal(record.result.reason, 'collision')
    assert.ok((await readFile(destination)).equals(sentinel))
    assert.equal((await readdir(trial.output)).length, 1)
    return { ...record, existingFilePreserved: true }
  })

  await scenario('07', async trial => {
    const { scope } = trial
    await scope.locator(input).setInputFiles(await trial.input(broken))
    await scope.locator(error).waitFor()
    assert.equal((await scope.locator(error).innerText()).trim(), en.errors.unsupportedJpegWebpPng)
    assert.equal(await scope.locator(`${output}, ${submit}`).count(), 0)
    assert.equal(trial.downloads.length, 0)
    const result = await lab.receipt(broken, 'failed', 'invalid_input', 'failed')
    await encode(trial, normal, 83)
    return { result, alert: true, quality: 83, recovery: await deliver(trial, normal, 83) }
  })

  await scenario('08', async trial => {
    const classification = await encode(trial, normal, 65)
    await chmod(trial.output, 0o500)
    await assert.rejects(access(trial.output, constants.W_OK), { code: 'EACCES' })
    assert.equal(trial.downloads.length, 0)
    assert.equal((await readdir(trial.output)).length, 0)
    return { result: await lab.receipt(normal, 'authorization_required', 'output_denied', classification), denial: 'EACCES' }
  })

  await scenario('09', async trial => {
    const classification = await encode(trial, normal, 65)
    const record = await lab.save(trial, await download(trial), normal, classification)
    assert.equal(record.result.reason, 'download_failed')
    assert.ok(record.result.downloadRequested && !record.result.downloadCompleted)
    assert.equal((await readdir(trial.output)).length, 0)
    return { ...record, acceptDownloads: false }
  })

  await scenario('10', async trial => {
    await encode(trial, normal, 65)
    await reset(trial)
    await encode(trial, normal, 65)
    assert.ok((await readFile(await (await download(trial)).path())).equals(reference))
    await reset(trial)
    const other = await trial.page.evaluate(async () => {
      const canvas = new OffscreenCanvas(320, 192)
      canvas.getContext('2d').fillRect(0, 0, 320, 192)
      const blob = await canvas.convertToBlob({ type: 'image/jpeg' })
      return Array.from(new Uint8Array(await blob.arrayBuffer()))
    })
    const bytes = Buffer.alloc(normal.data.length)
    Buffer.from(other).copy(bytes)
    const sameName = { ...normal, data: bytes, path: join(lab.root, normal.name) }
    await writeFile(sameName.path, bytes, { flag: 'wx', mode: 0o400 })
    lab.files.sameName = sameName
    await encode(trial, sameName, 65)
    const record = await deliver(trial, sameName, 65)
    assert.ok(!(await readFile(join(trial.output, sameName.compressed))).equals(reference))
    const preview = await trial.scope.locator('.transform-panel:last-child img').getAttribute('src')
    assert.ok(preview.startsWith(`blob:${origin}/`))
    await trial.page.evaluate(preview => {
      const revoke = URL.revokeObjectURL.bind(URL)
      URL.revokeObjectURL = url => {
        if (url === preview) window.previewReleased = true
        revoke(url)
      }
    }, preview)
    await trial.scope.locator('.compression-breadcrumb a').click()
    await trial.page.waitForURL(`${origin}/en/image-tools`)
    await trial.page.waitForFunction(() => window.previewReleased)
    await trial.page.goBack()
    await trial.page.waitForURL(`${origin}${toolPath}`)
    await trial.scope.locator(input).waitFor({ state: 'attached' })
    assert.equal(await trial.scope.locator(output).count(), 0)
    return { ...record, reselected: true, sameNameSizeDimensions: true, clearedAfterNavigation: true }
  })
}

async function layout(trial) {
  const geometry = await trial.scope.evaluate(root => {
    const box = root.getBoundingClientRect()
    const clipped = [...root.querySelectorAll('.compression-actions button, .compression-file-action')].some(button => {
      const rect = button.getBoundingClientRect()
      return rect.left < 0 || rect.right > innerWidth || button.scrollWidth > button.clientWidth + 1
    })
    return {
      width: box.width,
      centered: Math.abs(box.left + box.right - document.documentElement.clientWidth) <= 1,
      overflow: document.documentElement.scrollWidth > innerWidth || clipped,
    }
  })
  assert.ok(geometry.centered && geometry.width <= 960 && !geometry.overflow, JSON.stringify(geometry))
  return geometry.width
}

async function localizedTrial(trial, locale, next, width, copy) {
  await open(trial, locale.code)
  const { page, scope } = trial
  const pageCopy = copy.pages.compress
  const screenshot = state => page.screenshot({ path: join(evidence, `${locale.code}-${width}-${state}.png`), animations: 'disabled' })
  const text = async (selector, expected) => assert.equal((await scope.locator(selector).innerText()).trim(), expected)
  const container = await layout(trial)
  assert.equal(await page.locator('html').getAttribute('lang'), locale.htmlLang)
  await text('h1', copy.tools[tool.id].name)
  await text('.compression-picker .file-picker-primary', pageCopy.drop)
  await text('.compression-quality label', pageCopy.quality)
  if (locale.code === 'en') await screenshot('empty')
  await scope.locator(input).setInputFiles(await trial.input(broken))
  await text(error, copy.errors.unsupportedJpegWebpPng)
  await layout(trial)
  await select(trial, normal, 65)
  await text(submit, pageCopy.compressImage)
  await layout(trial)
  await scope.locator(submit).click()
  await scope.locator('.compression-status-spinner').waitFor()
  await text(cancel, copy.common.cancel)
  await text('button[type=submit]', pageCopy.compressing)
  await text(dirty, copy.errors.preparingImage)
  await layout(trial)
  trial.releaseWorker()
  await finish(trial, normal, 65)
  await text(output, copy.common.download)
  await text(submit, pageCopy.recompress)
  await layout(trial)
  const record = await deliver(trial, normal, 65)
  checkResult(record)
  await screenshot('result')
  const preview = scope.locator('.transform-panel:last-child .compression-preview')
  assert.ok(await preview.getAttribute('aria-label') === pageCopy.previewCompressed.replace('{name}', normal.name))
  await preview.click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  const closeButton = dialog.locator('.image-previewer-toolbar > button')
  await closeButton.click({ trial: true })
  assert.ok(await dialog.locator('.image-previewer-actions button').getAttribute('aria-label') === copy.common.download)
  assert.ok(await dialog.evaluate(element => element.scrollWidth <= innerWidth && element.scrollHeight <= innerHeight + 1))
  if (width === 320) await screenshot('preview')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await setQuality(scope, 73)
  await text(dirty, pageCopy.settingsChanged)
  assert.ok(await scope.locator(output).isDisabled())
  await preview.click()
  await dialog.waitFor()
  assert.ok(await dialog.locator('.image-previewer-actions button').isDisabled())
  await text('.compression-status', pageCopy.settingsChanged)
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await layout(trial)
  if (width === 320) await screenshot('stale')
  await reset(trial)
  await encode(trial, normal, 83)
  await page.locator('header.sticky button[aria-label]').last().click()
  await page.getByRole('menuitem', { name: next.name, exact: true }).click()
  await page.waitForURL(`${origin}/${next.code}${tool.url}`)
  await page.locator(`html[lang="${next.htmlLang}"]`).waitFor({ state: 'attached' })
  await checkQuality(scope, 83)
  assert.ok(await scope.locator(output).isEnabled())
  await reset(trial)
  trial.checkSession()
  report.matrix.push({ locale: locale.code, width, container, switchedTo: next.code, outputBytes: record.result.outputSizeBytes, network: trial.network })
  console.log(locale.code, width, container, next.code)
}

async function matrix() {
  for (const [index, locale] of supportedLocales.entries()) {
    const copy = locale.code === 'en' ? en : (await import(`../../app/i18n/${locale.code}.ts`)).messages
    const next = supportedLocales[(index + 1) % supportedLocales.length]
    for (const [width, height] of [[1440, 960], [768, 1024], [390, 844], [320, 600]]) {
      const trial = await lab.session({ width, height, holdWorker: true })
      try { await localizedTrial(trial, locale, next, width, copy) }
      finally { await trial.close() }
    }
  }
}

try {
  await cases()
  if (process.argv.includes('--matrix')) await matrix()
  report.passed = true
}
finally {
  await lab.close()
  await writeFile(join(evidence, 'results.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
}
