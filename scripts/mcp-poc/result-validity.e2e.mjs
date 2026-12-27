import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PDFDocument, PDFName } from 'pdf-lib'
import { unzipSync } from 'fflate'
import { supportedLocales } from '../../app/config/locales.ts'
import { tools } from '../../app/data/tools.ts'
import { createLab, origin } from './local-session.mjs'

const cache = fileURLToPath(new URL('../../.cache/mcp-phase15/', import.meta.url))
await mkdir(cache, { recursive: true })
const evidence = await mkdtemp(join(cache, 'tools-'))
console.log(evidence)
const lab = await createLab({ reuseBuildAssets: process.argv.includes('--matrix') })
const probe = process.argv.includes('--probe')
const probeTools = ['convert-image', 'resize-image', 'markdown-to-html', 'svg-optimizer', 'favicon-generator', 'document-field-extractor', 'palette-extractor', 'word-counter']
const matrix = process.argv.includes('--matrix')
const requested = process.argv.slice(2).filter(value => !value.startsWith('--'))
const report = { browser: lab.browser.version(), probe, cases: [], failures: [] }
const sizes = [[1440, 960], [768, 1024], [390, 844], [320, 600]]
const picker = 'main input[type=file]'
const submit = '.tool-page-actions button[type=submit]'
const primaryDownload = '.tool-page-actions button[type=button]'

function textFile(ext, value) {
  return { name: `MCP_SYNTH_${'long-'.repeat(12)}doc.${ext}`, mimeType: { svg: 'image/svg+xml', txt: 'text/plain', json: 'application/json' }[ext], buffer: Buffer.from(value) }
}

async function download(trial, selector) {
  const button = trial.page.locator(selector).first()
  await button.waitFor()
  const [item] = await Promise.all([trial.page.waitForEvent('download'), button.click()])
  assert.ok(item.url().startsWith(`blob:${origin}/`))
  assert.equal(await item.failure(), null)
  const path = await item.path()
  const data = await readFile(path)
  assert.ok(data.length)
  trial.record.bytes.push(data.length)
  trial.lastDownload = selector
  return { data, path }
}

async function changeAndExport(trial, control, value, button) {
  const count = trial.downloads.length
  await trial.page.evaluate(({ control, value, button }) => {
    const input = document.querySelector(control)
    const target = document.querySelector(button)
    if (!target || target.disabled) throw new Error(`Missing active download button ${button}`)
    if (value === null) input.click()
    else {
      input.value = value
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    target.click()
  }, { control, value, button })
  await trial.page.waitForTimeout(125)
  const stale = trial.downloads.slice(count)
  trial.record.staleEvents += stale.length
  if (probe && stale.length) {
    const staleBytes = await readFile(await stale[0].path())
    assert.ok(staleBytes.equals(trial.first.data))
    trial.record.sameBytes = true
  }
  else assert.equal(stale.length, 0, 'stale download')
}

async function blocked(trial, selector) {
  const before = trial.downloads.length
  const control = trial.page.locator(selector).first()
  assert.ok(await control.isDisabled())
  await control.dispatchEvent('click')
  await trial.page.waitForTimeout(100)
  assert.equal(trial.downloads.length, before)
}

async function interruptCanvas(trial, button, setting) {
  const count = trial.downloads.length
  await trial.page.evaluate(({ button, setting }) => {
    const start = document.querySelector(button)
    if (start.disabled) throw new Error('export unavailable')
    start.click()
    document.querySelector(setting).click()
  }, { button, setting })
  await trial.page.waitForTimeout(350)
  assert.equal(trial.downloads.length, count)
}

async function printWidths(pdf) {
  const document = await PDFDocument.load(pdf)
  return document.getPages().map(page => {
    const images = page.node.Resources().lookup(PDFName.of('XObject'))
    const image = images.lookup(images.keys()[0])
    return image.dict.lookup(PDFName.of('Width')).asNumber()
  })
}

async function printTest(trial) {
  const { page, record } = trial
  const button = '[data-download-pdf]'
  await page.locator(picker).first().setInputFiles([await trial.input(lab.files.normal), await trial.input(lab.files.lossless)])
  await page.locator('.smart-print-image').nth(1).waitFor()
  await page.locator('input[name$="-mode"][value="1"]').evaluate(input => input.click())
  const first = await printWidths((await download(trial, button)).data)
  assert.deepEqual(first, [320, 256])
  await page.evaluate(() => {
    const read = Blob.prototype.arrayBuffer
    Blob.prototype.arrayBuffer = async function () {
      if (this instanceof File) {
        Blob.prototype.arrayBuffer = read
        await new Promise(resolve => { window.resumePrint = resolve })
      }
      return read.call(this)
    }
  })
  await page.locator(button).click()
  await page.waitForFunction(() => window.resumePrint !== undefined)
  if (matrix) await layout(trial, 'processing')
  await page.locator('.smart-print-down').first().click()
  await page.evaluate(() => window.resumePrint())
  await page.waitForTimeout(300)
  assert.equal(trial.downloads.length, 1)
  const next = await printWidths((await download(trial, button)).data)
  assert.deepEqual(next, [256, 320])
  record.pdfWidths = [first, next]
}

const clips = new Map()
async function selectClip(trial, loud = false, input = picker) {
  const name = `MCP_SYNTH_${'video-'.repeat(10)}${loud ? 'loud' : 'quiet'}.mp4`
  const path = join(evidence, name)
  if (!clips.has(name)) {
    execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-n', '-f', 'lavfi', '-i', 'testsrc2=size=160x120:rate=12',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '4', '-c:v', 'libx264', '-g', '12',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-af', `volume=${loud ? 10 : -6}dB`, '-movflags', '+faststart', path])
    clips.set(name, await readFile(path))
  }
  assert.ok(clips.get(name).equals(await readFile(path)))
  await trial.page.locator(input).first().setInputFiles(path)
}

function loudness(path) {
  const probe = spawnSync('ffmpeg', ['-nostdin', '-i', path, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8' })
  assert.equal(probe.status, 0)
  return Number(/"input_i"\s*:\s*"([^"]+)"/.exec(probe.stderr)?.[1])
}

async function volumeTest(trial) {
  const { page, record } = trial
  const button = '[data-action=download]'
  await selectClip(trial, record.tool === 'decrease-video-volume')
  await page.locator('[data-action=process]').click()
  const first = loudness((await download(trial, button)).path)
  assert.ok(Math.abs(first + 16) < 0.6)
  const href = await page.locator(button).getAttribute('href')
  await page.locator('[data-setting=preset]').selectOption('custom')
  assert.equal(await page.locator(button).getAttribute('href'), href)
  await page.evaluate(() => {
    window.revoked = []
    const revoke = URL.revokeObjectURL.bind(URL)
    URL.revokeObjectURL = url => { window.revoked.push(url); revoke(url) }
  })
  await page.locator('[data-setting=target]').fill('-18')
  await page.locator(button).waitFor({ state: 'detached' })
  assert.ok(await page.evaluate(href => window.revoked.includes(href), href))
  assert.equal(trial.downloads.length, 1)
  await page.locator('[data-action=process]').click()
  const second = loudness((await download(trial, button)).path)
  assert.ok(Math.abs(second + 18) < 0.6)
  record.measuredLUFS = [first, second]
}

async function videoImageTest(trial) {
  const { page, record } = trial
  const thumbnail = record.tool === 'video-thumbnail'
  const generate = thumbnail ? 'button[aria-describedby=thumb-generate-note]' : '.sheet-actions .sheet-button-primary'
  const button = thumbnail ? 'button[aria-describedby=thumb-download-note]' : '.sheet-actions .sheet-button-secondary'
  const format = thumbnail ? 'thumb-format' : 'contact-sheet-format'
  await selectClip(trial)
  if (thumbnail) await page.locator('.thumb-button-primary').first().click()
  await page.locator(generate).click()
  const first = await download(trial, button)
  assert.equal(first.data.toString('ascii', 1, 4), 'PNG')
  for (const value of ['jpg', 'png', 'jpg']) {
    await page.locator(`input[name=${format}][value=${value}]`).evaluate(input => input.click())
    await blocked(trial, button)
  }
  await page.locator(generate).click()
  const second = await download(trial, button)
  assert.equal(second.data.readUInt16BE(), 0xffd8)
  assert.equal(dimensions(first.path), dimensions(second.path))
  record.dimensions = dimensions(second.path)
  const setting = thumbnail ? 'input[name=thumb-aspect][value="1:1"]' : 'input[name=contact-sheet-columns]:not(:checked)'
  await changeAndExport(trial, setting, null, button)
  await blocked(trial, button)
  await page.locator(generate).click()
  const revised = await download(trial, button)
  record.revisedDimensions = dimensions(revised.path)
  assert.notEqual(record.revisedDimensions, record.dimensions)
  if (thumbnail) {
    const [width, height] = record.revisedDimensions.split('x')
    assert.equal(width, height)
    await page.locator('.thumb-scrub input').fill('2')
    assert.ok(await page.locator(button).isEnabled())
    await page.locator('.thumb-scrub-actions button').click()
    await blocked(trial, button)
    await page.locator(generate).click()
    const nextFrame = await download(trial, button)
    assert.equal(dimensions(nextFrame.path), record.revisedDimensions)
    assert.ok(!nextFrame.data.equals(revised.data))
  }
}

async function layout(trial, state) {
  const { page, record } = trial
  for (const [width, height] of matrix ? sizes : sizes.slice(0, 1)) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const result = await page.locator('main').evaluate(root => {
      const visible = item => item.getBoundingClientRect().width > 2 && item.getBoundingClientRect().height > 2
      const clipped = [...root.querySelectorAll('button, a[download]')].filter(visible).filter(item => {
        const box = item.getBoundingClientRect()
        return box.left < -1 || box.right > innerWidth + 1 || item.scrollWidth > item.clientWidth + 2
      }).map(item => item.className)
      const entry = root.querySelector('.file-picker')
      const box = entry?.getBoundingClientRect()
      return { overflow: document.documentElement.scrollWidth - innerWidth, clipped,
        picker: box?.width ? [box.width, Math.round(box.left + box.right - document.documentElement.clientWidth)] : null,
        rawKey: /\b(?:pages|tools|common|errors)\.[\w-]+\./.test(root.innerText) }
    })
    record.layout.push({ state, width, ...result })
    assert.ok(!result.rawKey && result.overflow <= 1 && !result.clipped.length, JSON.stringify(result))
    if (matrix && record.locale === 'en' && state === 'result') {
      await page.screenshot({ path: join(evidence, `${record.tool}-${width}.png`), animations: 'disabled', fullPage: true })
    }
  }
  await page.setViewportSize({ width: 1440, height: 960 })
}

async function syntheticPdf(widths) {
  const pdf = await PDFDocument.create()
  pdf.setTitle('Synthetic document')
  for (const width of widths) pdf.addPage([width, 210]).drawText('Local test', { x: 20, y: 80 })
  return { name: `MCP_SYNTH_${widths.join('-')}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }
}

async function pageWidths(item) {
  return (await PDFDocument.load(item.data)).getPages().map(page => page.getWidth())
}

async function imageTransform(trial) {
  const { page, record } = trial
  const jpeg = record.tool === 'remove-metadata'
  const heic = record.tool === 'heic-to-jpg'
  const file = jpeg || heic ? lab.files.normal : lab.files.lossless
  const source = await trial.input(file)
  const path = heic ? join(evidence, `MCP_SYNTH_${record.locale}.heic`) : source
  if (heic) execFileSync('sips', ['-s', 'format', 'heic', source, '--out', path])
  for (let index = 0; index < 2; index++) {
    await page.locator(picker).first().setInputFiles(path)
    await page.locator(submit).click()
    await page.locator('.transform-arrow[data-state=success]').waitFor()
    const output = await download(trial, primaryDownload)
    assert.equal(dimensions(output.path), `${file.width}x${file.height}`)
    if (jpeg || heic) assert.equal(output.data.readUInt16BE(), 0xffd8)
    else assert.equal(output.data.toString('ascii', 1, 4), 'PNG')
    if (!index) {
      await page.locator('.tool-page-file-action').first().click()
      await page.locator(picker).first().waitFor({ state: 'attached' })
      assert.equal(await page.locator(primaryDownload).count(), 0)
    }
  }
}

const continuity = {
  'remove-metadata': imageTransform,
  'heic-to-jpg': imageTransform,
  'png-optimizer': imageTransform,
  'compress-image-with-pngdeer': imageTransform,
  async 'video-mute'(trial) {
    const { page } = trial
    await selectClip(trial)
    for (let index = 0; index < 2; index++) {
      await page.locator('[data-action=remove-audio]').click()
      const item = await download(trial, '[data-action=download-video]')
      const streams = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', item.path], { encoding: 'utf8' })
      assert.equal(streams.trim(), 'video')
      if (!index) {
        await selectClip(trial, true, '.mute-replace-input')
        await page.locator('[data-action=download-video]').waitFor({ state: 'detached' })
      }
    }
  },
  async 'exif-viewer'(trial) {
    const { page } = trial
    for (const file of [lab.files.normal, lab.files.lossless]) {
      await page.locator(picker).first().setInputFiles(await trial.input(file))
      await page.locator('.exif-file-meta').filter({ hasText: `${file.width} × ${file.height}` }).waitFor()
      if (file === lab.files.normal) await page.locator('.exif-replace').click()
    }
  },
  async 'file-text-count'({ page }) {
    for (const [text, count] of [['one two', '2'], ['three', '1']]) {
      await page.locator(picker).first().setInputFiles(textFile('txt', text))
      await page.locator('.ftc-primary-value').filter({ hasText: count }).waitFor()
      if (count === '2') await page.locator('.ftc-action').last().click()
    }
  },
  async 'document-viewer'({ page }) {
    for (const text of ['First synthetic text', 'Second synthetic text']) {
      await page.locator(picker).first().setInputFiles(textFile('txt', text))
      await page.locator('.dv-workspace').filter({ hasText: text }).waitFor()
      if (text.startsWith('First')) await page.locator('.dv-action').last().click()
    }
    assert.doesNotMatch(await page.locator('.dv-workspace').innerText(), /First synthetic/)
  },
  async 'document-metadata-remover'(trial) {
    const { page } = trial
    await page.locator(picker).first().setInputFiles(await syntheticPdf([144, 155]))
    await page.locator('[data-metadata-remove]').click()
    const first = await download(trial, '[data-metadata-download]')
    assert.deepEqual(await pageWidths(first), [144, 155])
    assert.ok(!(await PDFDocument.load(first.data)).getTitle())
    await page.locator('[data-metadata-remove] + button').click()
    await page.locator('[data-metadata-inspection]').waitFor({ state: 'detached' })
    await page.locator(picker).first().setInputFiles(await syntheticPdf([198]))
    assert.equal(await page.locator('[data-metadata-download]').count(), 0)
    await page.locator('[data-metadata-remove]').click()
    assert.deepEqual(await pageWidths(await download(trial, '[data-metadata-download]')), [198])
  },
  async 'image-to-pdf'(trial) {
    const { page } = trial
    await page.locator(picker).first().setInputFiles([await trial.input(lab.files.normal), await trial.input(lab.files.lossless)])
    const button = page.locator('main button.tool-page-button-primary').last()
    await button.click()
    assert.deepEqual(await printWidths((await download(trial, '.converter-output a[download]')).data), [320, 256])
    await page.locator('.image-actions').first().locator('button').nth(1).click()
    await page.locator('.converter-output').waitFor({ state: 'detached' })
    await button.click()
    assert.deepEqual(await printWidths((await download(trial, '.converter-output a[download]')).data), [256, 320])
  },
  async 'pdf-to-image'(trial) {
    const { page } = trial
    await page.locator(picker).first().setInputFiles(await syntheticPdf([144]))
    const button = page.locator('main button.tool-page-button-primary').last()
    const selector = '.converter-output a[download]'
    for (const format of ['png', 'jpg']) {
      await page.locator('.converter-controls select').nth(1).selectOption(format)
      assert.equal(await page.locator(selector).count(), 0)
      await button.click()
      const file = await download(trial, selector)
      const image = file.data.readUInt16BE() === 0x504b ? Object.values(unzipSync(file.data))[0] : file.data
      assert.equal(Buffer.from(image).readUInt16BE(), format === 'png' ? 0x8950 : 0xffd8)
    }
  },
  async 'merge-pdf'(trial) {
    const { page } = trial
    await page.locator(picker).first().setInputFiles([await syntheticPdf([150]), await syntheticPdf([160])])
    await page.locator('.merge-primary').click()
    assert.deepEqual(await pageWidths(await download(trial, '.merge-download')), [150, 160])
    await page.locator('[data-move=down]').first().click()
    await page.locator('.merge-download').waitFor({ state: 'detached' })
    await page.locator('.merge-primary').click()
    assert.deepEqual(await pageWidths(await download(trial, '.merge-download')), [160, 150])
  },
  async 'split-pdf'(trial) {
    const { page } = trial
    await page.locator(picker).first().setInputFiles(await syntheticPdf([150, 160]))
    await page.locator('[name=split-mode][value=ranges]').evaluate(input => input.click())
    for (const number of [1, 2]) {
      await page.locator('.split-range input').fill(String(number))
      assert.equal(await page.locator('.split-download').count(), 0)
      await page.locator('.split-primary').click()
      assert.deepEqual(await pageWidths(await download(trial, '.split-download')), [140 + number * 10])
    }
  },
  async 'qr-generator'(trial) {
    const { page } = trial
    const editor = 'main textarea'
    const button = 'main .tool-page-button-primary'
    await page.locator(editor).fill('First code')
    trial.first = await download(trial, button)
    await changeAndExport(trial, editor, 'Second code', button)
    assert.ok(!(await download(trial, button)).data.equals(trial.first.data))
  },
  async 'make-picture-black-and-white'(trial) {
    const { page } = trial
    await page.locator(picker).first().setInputFiles(await trial.input(lab.files.normal))
    for (const format of ['png', 'jpeg']) {
      await page.locator(`input[name=bw-format][value="image/${format}"]`).evaluate(input => input.click())
      const output = await download(trial, '.bw-download')
      assert.equal(output.data.readUInt16BE(), format === 'png' ? 0x8950 : 0xffd8)
    }
  },
  async 'app-icon-alpha-remover'(trial) {
    const { page } = trial
    await page.locator(picker).first().setInputFiles(await trial.input(lab.files.lossless))
    trial.first = await download(trial, '.alpha-button-primary')
    await changeAndExport(trial, 'input[name=alpha-background][value=black]', null, '.alpha-button-primary')
    assert.ok(!(await download(trial, '.alpha-button-primary')).data.equals(trial.first.data))
  },
  async 'svg-animation-presets'(trial) {
    const { page } = trial
    await page.locator(picker).first().setInputFiles(textFile('svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50"><circle cx="15" cy="15" r="10"/></svg>'))
    const button = 'main .tool-page-button-primary:visible'
    const first = await download(trial, button)
    await page.locator('input[name=svg-animation-preset]:not(:checked)').first().evaluate(input => input.click())
    const next = await download(trial, button)
    assert.match(next.data.toString(), /<svg/)
    assert.ok(!next.data.equals(first.data))
  },
  async 'sensitive-text-redactor'({ page, record }) {
    await page.evaluate(() => {
      window.copies = []
      Object.defineProperty(navigator.clipboard, 'writeText', { value: async text => window.copies.push(text) })
    })
    for (const prefix of ['Initial', 'Revised']) {
      await page.locator('[data-redaction-input]').fill(`${prefix} fake@example.test`)
      await page.locator('.text-workspace button[type=submit]').click()
      await page.waitForFunction(prefix => document.querySelector('[data-redaction-output]')?.value.startsWith(prefix), prefix)
      assert.doesNotMatch(await page.locator('[data-redaction-output]').inputValue(), /fake@example/)
    }
    const copy = '.output-panel button'
    await page.locator(copy).click()
    await page.evaluate(() => {
      document.querySelector('.redaction-options input[value=custom]').click()
      document.querySelector('.output-panel button').click()
      document.querySelector('.text-actions button:last-child').click()
    })
    record.staleEvents = await page.evaluate(() => window.copies.length - 1)
    assert.equal(record.staleEvents, 0)
    await page.locator('.custom-replacement input').fill('HIDDEN')
    await page.waitForFunction(() => document.querySelector('[data-redaction-output]')?.value === 'Revised HIDDEN')
    await page.locator(copy).click()
    assert.equal(await page.evaluate(() => window.copies.at(-1)), 'Revised HIDDEN')
  },
  async 'screenshot-redactor'(trial) {
    const { page } = trial
    await page.locator(picker).first().setInputFiles(await trial.input(lab.files.normal))
    const stage = page.locator('.redactor-stage[data-ready=true]')
    await stage.scrollIntoViewIfNeeded()
    const box = await stage.boundingBox()
    for (const offset of [-40, 20]) {
      await page.mouse.move(box.x + box.width / 2 + offset, box.y + box.height / 2 - 15)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width / 2 + offset + 25, box.y + box.height / 2 + 15, { steps: 5 })
      await page.mouse.up()
      assert.equal(await page.locator('.redactor-button-secondary').count(), 0)
      await page.locator('.redactor-button-primary').click()
      const next = await download(trial, '.redactor-button-secondary')
      if (trial.first) assert.ok(!next.data.equals(trial.first.data))
      trial.first = next
    }
  },
  async 'local-llm-hardware-calculator'({ page }) {
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', { value: async text => { window.copy = text } })
    })
    const search = page.locator('.llm-workbench:visible input[type=search]')
    for (const model of ['Llama', 'Qwen']) {
      await search.fill(model)
      await page.locator('.llm-toolbar:visible button').click()
      const rows = await page.evaluate(() => window.copy.split('\n').slice(1))
      assert.ok(rows.length && rows.every(row => row.toLowerCase().includes(model.toLowerCase())))
    }
  },
  async 'android-tv-debloat'(trial) {
    const { page } = trial
    for (const name of ['com.example.initial', 'com.example.revised']) {
      await page.locator('.tv-stage-button').nth(1).click()
      await page.locator('[data-tv-stage=import] textarea').fill(`package:${name}`)
      assert.equal(await page.locator('[data-tv-script]').count(), 0)
      await page.locator('[data-tv-stage=import] button[type=submit]').click()
      await page.locator('[data-tv-package] input').check()
      await page.locator('[data-tv-stage=review] .tv-primary').click()
      const text = (await download(trial, '.tv-script-option .tv-primary')).data.toString()
      assert.ok(text.includes(name))
      if (name.endsWith('revised')) assert.doesNotMatch(text, /com.example.initial/)
    }
  },
}

const tests = {
  ...continuity,
  'increase-video-volume': volumeTest,
  'decrease-video-volume': volumeTest,
  'video-thumbnail': videoImageTest,
  'video-contact-sheet': videoImageTest,
  async 'video-trimmer'(trial) {
    const { page, record } = trial
    await selectClip(trial)
    const end = page.locator('#trim-end')
    const button = '[data-action=download]'
    const duration = path => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], { encoding: 'utf8' }))
    await end.fill('00:00:03.000')
    await page.locator('[data-action=trim]').click()
    const first = duration((await download(trial, button)).path)
    for (const value of ['02', '03', '02']) {
      await end.fill(`00:00:${value}.000`)
      await blocked(trial, button)
    }
    await page.locator('[data-action=trim]').click()
    const next = duration((await download(trial, button)).path)
    record.duration = [first, next]
    assert.ok(Math.abs(first - 3) < 0.5 && Math.abs(next - 2) < 0.5, JSON.stringify(record.duration))
  },
  async 'video-frame-extractor'(trial) {
    const { page, record } = trial
    await selectClip(trial)
    const button = '.frame-results-heading .frame-button-secondary'
    trial.first = await download(trial, button)
    assert.equal(Object.keys(unzipSync(trial.first.data)).length, 10)
    await changeAndExport(trial, '#frame-count', '3', button)
    assert.equal(await page.locator('.frame-download').count(), 0)
    await page.locator('button.frame-button-primary[type=submit]').click()
    const frames = Object.values(unzipSync((await download(trial, button)).data))
    assert.equal(frames.length, 3)
    const single = await download(trial, '.frame-download')
    assert.ok(single.data.equals(frames[0]))
    record.frameCounts = [10, frames.length]
  },
  'smart-print': printTest,
  'save-your-paper': printTest,
  'chinese-homework-printer': printTest,
  async 'compress-image-to-target-size'(trial) {
    const { page } = trial
    await page.locator(picker).first().setInputFiles(await trial.input(lab.files.normal))
    const target = page.locator('[data-target-amount]')
    await page.locator('[data-target-unit]').selectOption('kb')
    await target.fill('500')
    await page.locator('[data-compress]').click()
    assert.ok((await download(trial, '[data-download]')).data.equals(lab.files.normal.data))
    await target.fill('20')
    await blocked(trial, '[data-download]')
    await target.fill('500')
    await blocked(trial, '[data-download]')
    await target.fill('20')
    await page.locator('[data-compress]').click()
    const fresh = await download(trial, '[data-download]')
    assert.ok(fresh.data.length <= 20000)
    assert.equal(await page.locator('[data-output-bytes]').getAttribute('data-output-bytes'), String(fresh.data.length))
  },
  async 'crop-image'(trial) {
    const { page, record } = trial
    const button = '.crop-button-primary'
    await page.locator(picker).first().setInputFiles(await trial.input(lab.files.normal))
    const first = dimensions((await download(trial, button)).path)
    await interruptCanvas(trial, button, '[name=crop-ratio][value=square]')
    const second = dimensions((await download(trial, button)).path)
    const [width, height] = second.split('x')
    assert.equal(width, height)
    assert.notEqual(first, second)
    record.dimensions = [first, second]
  },
  async 'face-blur'(trial) {
    const { page } = trial
    const button = '.face-download'
    await page.locator(picker).first().setInputFiles(await trial.input(lab.files.lossless))
    await page.locator('.face-settings-section button[aria-pressed]').click()
    const rect = await page.locator('.face-image').boundingBox()
    await page.mouse.move(rect.x + rect.width * 0.2, rect.y + rect.height * 0.2)
    await page.mouse.down()
    await page.mouse.move(rect.x + rect.width * 0.8, rect.y + rect.height * 0.8, { steps: 5 })
    await page.mouse.up()
    const first = await download(trial, button)
    await interruptCanvas(trial, button, '[name=face-effect][value=solid]')
    const second = await download(trial, button)
    const center = path => execFileSync('ffmpeg', ['-v', 'error', '-i', path, '-vf', 'crop=16:16', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'])
    assert.ok(new Set(center(first.path)).size > 8)
    assert.ok(new Set(center(second.path)).size <= 3)
  },
  async 'sensitive-file-redactor'(trial) {
    const { page } = trial
    const button = '.export-actions .tool-page-button-primary'
    const apply = page.locator('.review-panel .tool-page-button-primary')
    await page.locator(picker).first().setInputFiles(textFile('json', '{"password":12345,"enabled":true}'))
    await page.locator('.scan-actions button[type=submit]').click()
    const confirmation = page.locator('.rebuild-confirmation input')
    await confirmation.check()
    await apply.click()
    const first = JSON.parse((await download(trial, button)).data)
    assert.notEqual(first.password, 12345)
    await confirmation.uncheck()
    await blocked(trial, button)
    assert.ok(await apply.isDisabled())
    await page.locator('input[value=custom]').check()
    await page.locator('.custom-replacement input').fill('REMOVED')
    await confirmation.check()
    await apply.click()
    assert.deepEqual(JSON.parse((await download(trial, button)).data), { password: 'REMOVED', enabled: true })
    await page.locator('.custom-replacement input').fill('NEW')
    await blocked(trial, button)
    await apply.click()
    assert.equal(JSON.parse((await download(trial, button)).data).password, 'NEW')
  },
  async 'sprite-normal-map-generator'(trial) {
    const { page } = trial
    const button = '.sprite-settings .tool-page-button-primary'
    await page.locator(picker).first().setInputFiles(await trial.input(lab.files.lossless))
    trial.first = await download(trial, button)
    assert.equal(dimensions(trial.first.path), '256x160')
    await changeAndExport(trial, '.sprite-sheet input', null, button)
    const frames = '.sprite-settings button:last-of-type'
    await page.locator(`${frames}:enabled`).waitFor()
    const width = page.locator('.sprite-frames input').first()
    await width.fill('17')
    await page.locator('.sprite-error').waitFor()
    await blocked(trial, button)
    await blocked(trial, frames)
    await blocked(trial, '.sprite-settings button.tool-page-button-primary + button')
    await width.fill('128')
    const output = JSON.parse((await download(trial, frames)).data)
    assert.equal(output.animation.frame_count, 2)
    assert.equal(output.animation.frame_width, 128)
  },
  async 'palette-extractor'(trial) {
    const { page, record } = trial
    await page.evaluate(() => {
      window.copies = []
      Object.defineProperty(navigator.clipboard, 'writeText', { value: async text => window.copies.push(text) })
    })
    await page.locator(picker).first().setInputFiles(await trial.input(lab.files.normal))
    const swatches = page.locator('li .palette-swatch')
    await swatches.first().click()
    const initial = await swatches.count()
    const target = await page.evaluate(() => {
      const select = document.querySelector('.palette-settings select')
      const old = document.querySelector('li .palette-swatch')
      select.selectedIndex = select.selectedIndex ? 0 : 1
      select.dispatchEvent(new Event('change', { bubbles: true }))
      old.click()
      return Number(select.value)
    })
    record.staleEvents = await page.evaluate(() => window.copies.length - 1)
    if (!probe) assert.equal(record.staleEvents, 0)
    await page.locator('.palette-actions .tool-page-button-primary').click()
    assert.notEqual(initial, target)
    const values = await swatches.allInnerTexts()
    assert.equal(values.length, target)
    assert.equal(await page.evaluate(() => window.copies.at(-1)), values.map(value => value.trim()).join('\n'))
    record.colors = [initial, target]
  },
  async 'word-counter'(trial) {
    const { page, record } = trial
    const field = page.locator('.wc-textarea')
    await field.fill('one two')
    assert.equal(await page.locator('.wc-primary-value').innerText(), '2')
    const immediate = await field.evaluate(async input => {
      input.value = 'word '.repeat(40000)
      input.dispatchEvent(new Event('input', { bubbles: true }))
      await Promise.resolve()
      return document.querySelector('.wc-primary-value').innerText
    })
    record.staleEvents = Number(immediate === '2')
    if (!probe) assert.equal(immediate, '—')
    await page.waitForFunction(() => document.querySelector('.wc-primary-value').innerText.replace(/\D/g, '') === '40000')
    await field.fill('updated')
    assert.equal(await page.locator('.wc-primary-value').innerText(), '1')
  },
  async 'convert-image'(trial) {
    const { page } = trial
    await page.locator(picker).first().setInputFiles(await trial.input(lab.files.normal))
    await page.locator('input[name=convert-output-format][value=webp]').evaluate(input => input.click())
    await page.locator(submit).click()
    await page.locator('.transform-arrow[data-state=success]').waitFor()
    trial.first = await download(trial, primaryDownload)
    assert.equal(trial.first.data.toString('ascii', 8, 12), 'WEBP')
    await changeAndExport(trial, 'input[name=convert-output-format][value=png]', null, primaryDownload)
    await page.locator(submit).click()
    await page.locator('.transform-arrow[data-state=success]').waitFor()
    assert.equal((await download(trial, primaryDownload)).data.toString('ascii', 1, 4), 'PNG')
  },
  async 'resize-image'(trial) {
    const { page } = trial
    await page.locator(picker).first().setInputFiles(await trial.input(lab.files.normal))
    await page.locator('#resize-width').fill('160')
    await page.locator(submit).click()
    await page.locator('.transform-arrow[data-state=success]').waitFor()
    trial.first = await download(trial, primaryDownload)
    await changeAndExport(trial, '#resize-width', '80', primaryDownload)
    await page.locator(submit).click()
    await page.locator('.transform-arrow[data-state=success]').waitFor()
    const second = await download(trial, primaryDownload)
    assert.equal(dimensions(trial.first.path), '160x96')
    assert.equal(dimensions(second.path), '80x48')
  },
  async 'markdown-to-html'(trial) {
    const { page } = trial
    const editor = '.markdown-editor textarea'
    await page.locator(editor).fill('# Initial')
    await page.locator('.markdown-code').filter({ hasText: 'Initial' }).waitFor()
    trial.first = await download(trial, '.markdown-download')
    assert.match(trial.first.data.toString(), /Initial/)
    await changeAndExport(trial, editor, '# Revised', '.markdown-download')
    const next = await download(trial, '.markdown-download')
    assert.match(next.data.toString(), /Revised/)
    assert.doesNotMatch(next.data.toString(), /Initial/)
  },
  async 'svg-optimizer'(trial) {
    const { page } = trial
    const button = '.svg-actions .svg-button-primary'
    await page.locator(picker).first().setInputFiles(textFile('svg', '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><!--Initial--><path d="M1 2 L12.3456 24"/></svg>'))
    await page.locator('.svg-actions button:enabled:nth-child(2)').waitFor()
    trial.first = await download(trial, button)
    assert.match(trial.first.data.toString(), /Initial/)
    await changeAndExport(trial, '.svg-settings .svg-switch:last-of-type input', null, button)
    assert.doesNotMatch((await download(trial, button)).data.toString(), /Initial/)
  },
  async 'favicon-generator'(trial) {
    const { page } = trial
    const button = '.favicon-export-actions button'
    await page.locator(picker).first().setInputFiles(await trial.input(lab.files.normal))
    trial.first = await download(trial, button)
    await changeAndExport(trial, '#favicon-padding', '28', button)
    const next = await download(trial, button)
    assert.equal(next.data.readUInt16LE(2), 1)
    assert.ok(!next.data.equals(trial.first.data))
  },
  async 'document-field-extractor'(trial) {
    const { page } = trial
    const button = '[data-extractor-download]'
    await page.locator(picker).first().setInputFiles(textFile('txt', 'First: alpha\nSecond: beta'))
    await page.locator('[data-field-key]').fill('field')
    await page.locator('[data-field-label]').fill('First')
    await page.locator('[data-extractor-submit]').click()
    trial.first = await download(trial, button)
    assert.equal(JSON.parse(trial.first.data).field, 'alpha')
    await changeAndExport(trial, '[data-field-label]', 'Second', button)
    await page.locator('[data-extractor-submit]').click()
    assert.equal(JSON.parse((await download(trial, button)).data).field, 'beta')
  },
}

function dimensions(path) {
  return execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=s=x:p=0', path], { encoding: 'utf8' }).trim()
}

async function run(id, locale, next) {
  const tool = tools.find(item => item.id === id && item.status === 'ready' && item.localOnly)
  assert.ok(tool && tests[id])
  const trial = await lab.session({ tool })
  const { page } = trial
  if (tool.category === 'video-tools') page.setDefaultTimeout(45000)
  trial.record = { tool: id, locale: locale.code, bytes: [], staleEvents: 0, layout: [], network: trial.network }
  try {
    const response = await page.goto(`${origin}/${locale.code}${tool.url}`, { waitUntil: 'domcontentloaded' })
    assert.equal(response.status(), 200)
    await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false, null, { timeout: 45000 })
    await page.locator('.dockbar-border-light').waitFor({ state: 'attached', timeout: 45000 })
    assert.equal(await page.locator('html').getAttribute('lang'), locale.htmlLang)
    trial.checkSession()
    if (matrix) await layout(trial, 'initial')
    await tests[id](trial)
    await layout(trial, 'result')
    if (matrix) {
      const heading = await page.locator('main h1').first().elementHandle()
      await page.locator('header.sticky button[aria-label]').last().click()
      await page.getByRole('menuitem', { name: next.name, exact: true }).click()
      await page.waitForURL(`${origin}/${next.code}${tool.url}`)
      await page.locator(`html[lang="${next.htmlLang}"]`).waitFor({ state: 'attached' })
      assert.ok(await heading.evaluate(node => node.isConnected))
      if (trial.lastDownload) {
        const active = page.locator(trial.lastDownload).first()
        await active.waitFor()
        assert.ok(await active.isEnabled(), `${id} lost its export on locale change`)
      }
      trial.record.switchedTo = next.code
    }
    trial.record.network = await trial.finish()
    report.cases.push(trial.record)
    console.log(id, locale.code, trial.record.bytes, trial.record.staleEvents)
  }
  catch (error) {
    report.failures.push({ ...trial.record, error: error.message.slice(0, 450) })
    console.error(id, locale.code, error.message.slice(0, 350), trial.network)
    if (!page.isClosed()) await page.screenshot({ path: join(evidence, `${id}-${locale.code}-failure.png`), animations: 'disabled' }).catch(() => {})
    process.exitCode = 1
  }
  finally { await trial.close() }
}

try {
  const identifiers = probe ? probeTools : Object.keys(tests)
  for (const id of requested.length ? requested : identifiers) {
    assert.ok(identifiers.includes(id), `Unsupported case ${id}`)
    for (const [index, locale] of supportedLocales.entries()) {
      await run(id, locale, supportedLocales[(index + 1) % supportedLocales.length])
      if (!matrix || report.failures.at(-1)?.tool === id) break
    }
  }
}
finally {
  try { await writeFile(join(evidence, 'results.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' }) }
  finally { await lab.close() }
}
