import assert from 'node:assert/strict'
import { constants } from 'node:fs'
import { access, chmod, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { supportedLocales } from '../../app/config/locales.ts'
import { compressionQuality } from '../../app/processing/image-compression/constraints.ts'
import { en } from '../../app/i18n/en.ts'
import { createLab, origin } from './local-session.mjs'
import {
  recipe, workspaceSelector, tool, target, number, slider, output, input, submit, cancel, inspect, waitState, open, select,
  checkQuality, setQuality, reset, start, outcome, finish, encode, requestDownload as download, saveCurrent,
} from './compress-image-contract.mjs'

const fixture = JSON.parse(await readFile(new URL('./fixtures/compress-image.tool.json', import.meta.url), 'utf8'))
const agent = process.argv.includes('--agent')
const smoke = process.argv.includes('--smoke')
const selected = smoke ? ['01'] : agent ? ['01', '02', '03', '04', '05', '07', '15'] : null
const cache = fileURLToPath(new URL(selected ? '../../.cache/mcp-phase3/' : '../../.cache/mcp-phase2/', import.meta.url))
await mkdir(cache, { recursive: true })
const evidence = await mkdtemp(join(cache, 'sdk-'))
console.log(evidence)
const lab = await createLab()
const { normal, optimized, replacement, lossless, broken } = lab.files
const report = { browser: lab.browser.version(), mode: agent ? 'agent' : 'normal', recipeVersion: recipe.recipeVersion, contractVersion: recipe.contractVersion, scenarios: [], matrix: [], passed: false }
const error = '[role=alert]'
const dirty = `${target('controls')} [role=status]`
const disabledOutput = `${target('output-panel')} button:disabled`
const compress = en.pages.compress

async function invalid(trial, file) {
  await trial.scope.locator(input).setInputFiles(await trial.input(file))
  trial.revision++
  const { root } = await waitState(trial, 'error')
  assert.equal(root.error, 'unsupported_format')
  assert.ok(await trial.scope.locator(submit).isDisabled())
}

async function deliver(trial, file, quality) {
  const record = await saveCurrent(lab, trial, file, quality)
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
  if (selected && !selected.includes(id)) return
  const start = performance.now()
  const trial = await lab.session({ holdWorker: id === '05', acceptDownloads: id !== '09', agent, mockAnalytics: smoke && !agent })
  try {
    await open(trial)
    await trial.armWorker()
    const record = await test(trial)
    checkResult(record)
    if (record.recovery) checkResult(record.recovery)
    const network = await trial.finish()
    const elapsedMs = Math.round(performance.now() - start)
    report.scenarios.push({ id, ...record, revision: trial.revision, executionId: trial.executionId, downloadEvents: trial.downloads.length, network, elapsedMs })
    console.log(id, record.result.status, record.result.processingOutcome, record.result.outputSizeBytes)
  }
  catch (error) {
    report.failure = { id, network: trial.network, downloadEvents: trial.downloads.length }
    throw error
  }
  finally { await trial.close() }
}

async function cases() {
  let reference
  await scenario('01', async trial => {
    await encode(trial, normal, 65)
    report.example = await inspect(trial)
    const record = await deliver(trial, normal, 65)
    reference = await readFile(join(trial.output, normal.compressed))
    return { ...record, quality: 65 }
  })

  await scenario('02', async trial => {
    await encode(trial, optimized, 100)
    const preview = trial.scope.locator(target('preview'))
    if (!agent) {
      const dimensions = `${optimized.width} × ${optimized.height}`
      const metadata = panel => trial.scope.locator(target(panel)).getByRole('paragraph').filter({ hasText: dimensions }).innerText()
      assert.equal(await metadata('input-panel'), await metadata('output-panel'))
      assert.equal(await preview.getAttribute('aria-label'), compress.previewOriginal.replace('{name}', optimized.name))
    }
    const previewBytes = await preview.locator('img').evaluate(async image => Array.from(new Uint8Array(await (await fetch(image.src)).arrayBuffer())))
    assert.ok(Buffer.from(previewBytes).equals(optimized.data))
    const record = await deliver(trial, optimized, 100)
    assert.ok((await readFile(join(trial.output, optimized.name))).equals(optimized.data))
    await setQuality(trial.scope, 65)
    await waitState(trial, 'stale')
    assert.ok(await trial.scope.locator(disabledOutput).isDisabled())
    return { ...record, quality: 100, sameSuggestedName: true, byteIdentical: true, previewMatches: true }
  })

  await scenario('03', async trial => {
    const { scope, page } = trial
    await encode(trial, normal, 65)
    const preview = scope.locator(target('preview'))
    const src = await preview.locator('img').getAttribute('src')
    const modalDownload = page.locator(target('preview-download'))
    for (const draft of ['', '65.4', '065']) {
      await scope.locator(number).fill(draft)
      await scope.locator(number).blur()
      await checkQuality(scope, 65)
      assert.ok(await scope.locator(output).isEnabled())
    }
    await preview.click()
    await outcome(trial, normal, 65)
    const { controls } = await inspect(trial)
    assert.deepEqual(controls['preview-download'], { ...controls.download, id: 'preview-download' })
    const [saved] = await Promise.all([page.waitForEvent('download'), modalDownload.click()])
    assert.equal(await saved.failure(), null)
    assert.ok((await readFile(await saved.path())).equals(reference))
    await outcome(trial, normal, 65)
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await setQuality(scope, 73)
    const stale = await waitState(trial, 'stale')
    assert.equal(stale.root['applied-quality'], '65')
    assert.equal(stale.root['effective-quality'], '73')
    await assert.rejects(download(trial), /No current completed result/)
    assert.ok(await scope.locator(dirty).isVisible())
    if (!agent) assert.equal((await scope.locator(dirty).innerText()).trim(), compress.settingsChanged)
    assert.equal(await preview.locator('img').getAttribute('src'), src)
    assert.ok(await scope.locator(disabledOutput).isDisabled())
    await scope.locator(disabledOutput).dispatchEvent('click')
    await preview.click()
    const dialog = page.getByRole('dialog')
    await dialog.waitFor()
    await waitState(trial, 'stale')
    assert.ok(await dialog.locator('button:disabled').isDisabled())
    if (!agent) {
      const messages = await dialog.getByRole('status').allInnerTexts()
      assert.ok(messages.includes(`${compress.recompress} · ${compress.qualityMode.replace('{value}', '65')}`))
    }
    await dialog.locator('button:disabled').dispatchEvent('click')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await scope.locator(slider).fill('65')
    await checkQuality(scope, 65)
    await waitState(trial, 'stale')
    await assert.rejects(download(trial), /No current completed result/)
    assert.ok(await scope.locator(disabledOutput).isDisabled())
    await scope.locator(disabledOutput).dispatchEvent('click')
    await page.waitForTimeout(150)
    assert.equal(trial.downloads.length, 1)
    const result = await lab.receipt(normal, 'stopped', 'stale_result', 'not_started')
    assert.equal((await readdir(trial.output)).length, 0)
    await setQuality(scope, 73)
    await start(trial, 73)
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
    await start(trial, undefined)
    const { root } = await waitState(trial, 'processing')
    assert.equal(root['applied-mode'], 'lossless')
    assert.equal(root['applied-quality'], undefined)
    await trial.waitForWorker()
    assert.equal(trial.network.workerRequests, 1)
    assert.ok(await scope.locator(submit).isDisabled())
    if (!agent) {
      await trial.page.waitForFunction(selector => document.querySelector(selector)?.textContent.trim(), dirty)
      await scope.locator(submit).evaluate(button => button.form.requestSubmit())
    }
    await waitState(trial, 'processing')
    await scope.locator(cancel).click()
    trial.releaseWorker()
    await waitState(trial, 'cancelled')
    if (!agent) assert.equal((await scope.locator(dirty).innerText()).trim(), en.errors.compressionCancelledReady)
    assert.equal(await scope.locator(`${output}, ${error}, ${cancel}`).count(), 0)
    assert.equal(trial.downloads.length, 0)
    const result = await lab.receipt(lossless, 'cancelled', 'cancelled', 'cancelled')
    await start(trial, undefined)
    await finish(trial, lossless)
    const recovery = await deliver(trial, lossless)
    assert.ok(trial.network.wasmRequests > 0 && trial.downloads.length === 1)
    return { result, delayedLocalWorker: true, recovery }
  })

  await scenario('06', async trial => {
    const destination = join(trial.output, normal.compressed)
    const sentinel = Buffer.from('previous synthetic output')
    await writeFile(destination, sentinel, { flag: 'wx' })
    await encode(trial, normal, 65)
    const record = await saveCurrent(lab, trial, normal, 65)
    assert.equal(record.result.reason, 'collision')
    assert.ok((await readFile(destination)).equals(sentinel))
    assert.equal((await readdir(trial.output)).length, 1)
    return { ...record, existingFilePreserved: true }
  })

  await scenario('07', async trial => {
    const { scope } = trial
    await invalid(trial, broken)
    assert.ok(await scope.locator(error).isVisible())
    if (!agent) assert.equal((await scope.locator(error).innerText()).trim(), en.errors.unsupportedJpegWebpPng)
    assert.equal(await scope.locator(output).count(), 0)
    assert.equal(trial.downloads.length, 0)
    const result = await lab.receipt(broken, 'failed', 'invalid_input', 'failed')
    await encode(trial, normal, 83)
    return { result, alert: true, quality: 83, recovery: await deliver(trial, normal, 83) }
  })

  await scenario('08', async trial => {
    const classification = await encode(trial, normal, 65)
    await chmod(trial.output, 0o500)
    await assert.rejects(access(trial.output, constants.W_OK), { code: 'EACCES' })
    await assert.rejects(download(trial), { code: 'EACCES' })
    assert.equal(trial.downloads.length, 0)
    assert.equal((await readdir(trial.output)).length, 0)
    return { result: await lab.receipt(normal, 'authorization_required', 'output_denied', classification), denial: 'EACCES' }
  })

  await scenario('09', async trial => {
    await encode(trial, normal, 65)
    const record = await saveCurrent(lab, trial, normal, 65)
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
    const preview = await trial.scope.locator(target('preview')).locator('img').getAttribute('src')
    assert.ok(preview.startsWith(`blob:${origin}/`))
    await trial.page.evaluate(preview => {
      const revoke = URL.revokeObjectURL.bind(URL)
      URL.revokeObjectURL = url => {
        if (url === preview) window.previewReleased = true
        revoke(url)
      }
    }, preview)
    await trial.page.locator('main nav a[href="/en/image-tools"]').click()
    await trial.page.waitForURL(`${origin}/en/image-tools`)
    await trial.page.waitForFunction(() => window.previewReleased)
    await trial.page.goBack()
    await trial.page.waitForURL(trial.address)
    await trial.scope.locator(input).waitFor({ state: 'attached' })
    assert.equal(await trial.scope.locator(output).count(), 0)
    return { ...record, reselected: true, sameNameSizeDimensions: true, clearedAfterNavigation: true }
  })

  await scenario('11', async trial => {
    const value = compressionQuality.default
    await select(trial, normal)
    await start(trial, value)
    await trial.page.locator(`${workspaceSelector}[data-agent-state="completed"]`).waitFor()
    await finish(trial, normal, value)
    await start(trial, value)
    await finish(trial, normal, value)
    return { ...await deliver(trial, normal, value), defaultQuality: value, submissions: 2, firstPollCompleted: true }
  })

  await scenario('12', async trial => {
    await select(trial, replacement)
    for (const [draft, expected] of [['12', compressionQuality.min], ['101', compressionQuality.max], ['54.6', 55]]) {
      await trial.scope.locator(number).fill(draft)
      await trial.scope.locator(number).blur()
      await checkQuality(trial.scope, expected)
    }
    await start(trial, 55)
    await finish(trial, replacement, 55)
    return { ...await deliver(trial, replacement, 55), normalizedQuality: 55 }
  })

  await scenario('13', async trial => {
    const { page, scope } = trial
    await page.evaluate(() => {
      const original = Blob.prototype.arrayBuffer
      Blob.prototype.arrayBuffer = async function () {
        Blob.prototype.arrayBuffer = original
        await new Promise(resolve => { window.resumeRead = resolve })
        return original.call(this)
      }
    })
    await scope.locator(input).setInputFiles(await trial.input(normal))
    trial.revision++
    await waitState(trial, 'reading')
    await page.waitForFunction(() => !!window.resumeRead)
    await reset(trial)
    await encode(trial, replacement, 55)
    await page.evaluate(() => window.resumeRead())
    await page.waitForTimeout(100)
    return { ...await deliver(trial, replacement, 55), ignoredLateRead: true }
  })

  await scenario('14', async trial => {
    await select(trial, normal, 65)
    await trial.page.evaluate(() => {
      const original = Blob.prototype.arrayBuffer
      Blob.prototype.arrayBuffer = async function () {
        Blob.prototype.arrayBuffer = original
        throw new Error('Synthetic read failure')
      }
    })
    await start(trial, 65)
    const { root } = await waitState(trial, 'error')
    assert.equal(root.error, 'processing_failed')
    assert.equal(root['applied-quality'], '65')
    assert.equal(trial.downloads.length, 0)
    await start(trial, 65)
    await finish(trial, normal, 65)
    return { ...await deliver(trial, normal, 65), recoveredFrom: root.error }
  })

  await scenario('15', async trial => {
    await encode(trial, normal, 65)
    // Negative host checks only. Changing DOM claims cannot change the execution context.
    await trial.scope.evaluate(root => { delete root.dataset.agentMode })
    await assert.rejects(download(trial), /Unexpected document mode/)
    await trial.scope.evaluate((root, mode) => { root.dataset.agentMode = mode }, agent ? 'normal' : 'agent')
    await assert.rejects(download(trial), /Unexpected document mode/)
    await trial.scope.evaluate((root, mode) => { root.dataset.agentMode = mode }, trial.mode)
    await trial.scope.evaluate(root => { root.dataset.agentVersion = '999' })
    await assert.rejects(download(trial), /Unsupported contract version/)
    assert.equal(trial.downloads.length, 0)
    assert.deepEqual(await readdir(trial.output), [])
    return { result: await lab.receipt(normal, 'stopped', 'ambiguous_result', 'unknown'), unsupportedVersion: true, rejectedMissingAndWrongMode: true }
  })

  await scenario('16', async trial => {
    const { scope, page } = trial
    await scope.locator(input).setInputFiles({ name: 'MCP_SYNTH_empty.jpg', mimeType: normal.mime, buffer: Buffer.alloc(0) })
    trial.revision++
    assert.equal((await waitState(trial, 'error')).root.error, 'invalid_input')
    await page.evaluate(() => {
      const original = Blob.prototype.arrayBuffer
      Blob.prototype.arrayBuffer = async function () {
        Blob.prototype.arrayBuffer = original
        throw new Error('Synthetic read failure')
      }
    })
    await scope.locator(input).setInputFiles(await trial.input(normal))
    trial.revision++
    assert.equal((await waitState(trial, 'error')).root.error, 'input_read_failed')
    await encode(trial, normal, 65)
    await page.evaluate(() => {
      const original = HTMLAnchorElement.prototype.click
      HTMLAnchorElement.prototype.click = function () {
        HTMLAnchorElement.prototype.click = original
        throw new Error('Synthetic click failure')
      }
    })
    await scope.locator(output).click()
    assert.equal((await waitState(trial, 'error')).root.error, 'download_start_failed')
    assert.equal(trial.downloads.length, 0)
    await start(trial, 65)
    await finish(trial, normal, 65)
    return { ...await deliver(trial, normal, 65), recoveredFrom: ['invalid_input', 'input_read_failed', 'download_start_failed'] }
  })
}

async function layout(trial) {
  const geometry = await trial.scope.evaluate(root => {
    const box = root.getBoundingClientRect()
    const clipped = [...root.querySelectorAll('button')].some(button => {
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
  await trial.armWorker()
  const { page, scope } = trial
  const pageCopy = copy.pages.compress
  const screenshot = state => page.screenshot({ path: join(evidence, `${locale.code}-${width}-${state}.png`), animations: 'disabled' })
  const text = async (selector, expected) => assert.equal((await scope.locator(selector).innerText()).trim(), expected)
  const container = await layout(trial)
  assert.equal(await page.locator('html').getAttribute('lang'), locale.htmlLang)
  assert.equal((await page.locator('main h1').innerText()).trim(), copy.tools[tool.id].name)
  assert.ok((await scope.locator(target('choose-file')).innerText()).includes(pageCopy.drop))
  await text('label[for="compression-quality-value"]', pageCopy.quality)
  if (locale.code === 'en') await screenshot('empty')
  await invalid(trial, broken)
  await text(error, copy.errors.unsupportedJpegWebpPng)
  await layout(trial)
  await select(trial, normal, 65)
  await text(submit, pageCopy.compressImage)
  await layout(trial)
  await start(trial, 65)
  const { root } = await waitState(trial, 'processing')
  assert.equal(root['applied-quality'], '65')
  await page.waitForFunction(selector => document.querySelector(selector)?.textContent.trim(), dirty)
  await text(cancel, copy.common.cancel)
  await text(submit, pageCopy.compressing)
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
  const preview = scope.locator(target('preview'))
  assert.ok(await preview.getAttribute('aria-label') === pageCopy.previewCompressed.replace('{name}', normal.name))
  await preview.click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  const closeButton = dialog.getByRole('button', { name: copy.components.preview.close, exact: true })
  await closeButton.click({ trial: true })
  assert.ok(await dialog.locator(target('preview-download')).getAttribute('aria-label') === copy.common.download)
  assert.ok(await dialog.evaluate(element => element.scrollWidth <= innerWidth && element.scrollHeight <= innerHeight + 1))
  if (width === 320) await screenshot('preview')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await setQuality(scope, 73)
  await text(dirty, pageCopy.settingsChanged)
  await waitState(trial, 'stale')
  assert.ok(await scope.locator(disabledOutput).isDisabled())
  await preview.click()
  await dialog.waitFor()
  assert.ok(await dialog.locator('button:disabled').isDisabled())
  await text(dirty, pageCopy.settingsChanged)
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await layout(trial)
  if (width === 320) await screenshot('stale')
  await reset(trial)
  await encode(trial, normal, 83)
  await page.getByRole('banner').getByRole('button', { name: copy.nav.languageCurrent.replace('{name}', locale.name), exact: true }).click()
  await page.getByRole('menuitem', { name: next.name, exact: true }).click()
  await page.waitForURL(`${origin}/${next.code}${tool.url}`)
  trial.address = `${origin}/${next.code}${tool.url}`
  await page.locator(`html[lang="${next.htmlLang}"]`).waitFor({ state: 'attached' })
  await outcome(trial, normal, 83)
  await reset(trial)
  const network = await trial.finish()
  report.matrix.push({ locale: locale.code, width, container, switchedTo: next.code, outputBytes: record.result.outputSizeBytes, network })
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
  if (selected) assert.deepEqual(report.scenarios.map(item => item.id), selected)
  else if (process.argv.includes('--matrix')) await matrix()
  report.passed = true
}
finally {
  await lab.close()
  await writeFile(join(evidence, 'results.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
}
