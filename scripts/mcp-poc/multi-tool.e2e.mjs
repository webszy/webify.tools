import assert from 'node:assert/strict'
import { access, constants, mkdtemp, readFile, realpath, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { getExecutionRecipe, validateExecutionRecipe } from '../../app/agent/recipe.ts'
import { discoverable, registeredTools } from '../../app/agent/registry.ts'
import { tools } from '../../app/data/tools.ts'
import { canonicalOrigin, evidenceDirectory } from '../lib/local-e2e.mjs'
import { withLocalWorker } from '../lib/local-worker.mjs'
import { saveCheckedFile, saveFrameGroup, savePdfGroup, saveSpriteGroup } from './staged-download.mjs'
import { expectAttributes, expectNoResult } from './recipe-dom.mjs'

const directory = evidenceDirectory('multi-tool')
const candidate = process.argv.includes('--candidate')
const available = registeredTools.filter(({ entry }) => candidate || discoverable(entry.status, true)).map(({ entry }) => entry.toolId)
const selected = process.argv.slice(2).filter(arg => arg !== '--candidate')
assert.ok(selected.every(id => available.includes(id)), 'Unknown tool filter')
const ids = selected.length ? selected : available
const report = { candidate, trials: [] }

async function recipes(origin) {
  const result = new Map()
  // Before promotion, only the in-process lookup is allowed to see implemented tools.
  const client = new Client({ name: 'webify-sdk-lab', version: '1' })
  if (!candidate) await client.connect(new StreamableHTTPClientTransport(new URL('/api/mcp', origin)))
  try {
    if (!candidate) {
      const list = await client.callTool({ name: 'webify_list_tools', arguments: {} })
      assert.deepEqual(list.structuredContent.tools.map(item => item.toolId).sort(), [...available].sort())
    }
    for (const toolId of ids) {
      const expected = getExecutionRecipe(toolId, 'en')
      assert.ok(expected.ok)
      let value
      if (candidate) value = JSON.parse(JSON.stringify(expected.recipe))
      else {
        const data = await client.callTool({ name: 'webify_get_execution_recipe', arguments: { toolId } })
        value = data.structuredContent.recipe
        assert.equal(data.structuredContent.url, 'https://webify.tools' + expected.recipe.page.path + '?mode=agent')
      }
      const validated = validateExecutionRecipe(value)
      assert.deepEqual(validated, expected)
      result.set(toolId, validated.recipe)
    }
  }
  finally { if (!candidate) await client.close() }
  return result
}

async function verifyDocument(response, recipe, mode) {
  assert.equal(response.status(), 200)
  const agent = mode === 'agent'
  if (agent) {
    assert.equal(response.headers()['cache-control'], 'private, no-store, no-transform')
    assert.equal(response.headers()['referrer-policy'], 'no-referrer')
    assert.equal(response.headers()['x-robots-tag'], 'noindex, nofollow')
    assert.equal(response.headers()['set-cookie'], undefined)
  }
  const dom = new JSDOM(await response.text())
  try {
    const doc = dom.window.document
    assert.equal(doc.querySelector('link[rel=canonical]').href, canonicalOrigin() + recipe.page.path)
    assert.equal(doc.querySelector('meta[name=robots]').content, agent ? 'noindex, nofollow' : 'index, follow')
    assert.equal(doc.querySelectorAll('[data-agent-tool]').length, 1)
    const root = doc.querySelector('[data-agent-tool]')
    assert.equal(root.dataset.agentTool, recipe.toolId)
    assert.equal(root.dataset.agentMode, mode)
    assert.equal(root.dataset.agentVersion, recipe.contractVersion)
    assert.equal(root.dataset.agentState, 'mounting')
    assert.equal(root.querySelectorAll('[data-agent-id="source-file"]').length, Number(Boolean(recipe.inputs.file || recipe.inputs.files)))
    assert.equal(!!doc.querySelector('.tools-layout > header'), !agent)
    assert.equal(!!doc.querySelector('script[type="application/ld+json"]'), !agent)
    if (agent) assert.equal(doc.querySelectorAll('script[src^="http"], .site-footer, .dockbar-surface, .tool-page-breadcrumb').length, 0)
  }
  finally { dom.window.close() }
}

async function run(origin) {
  process.env.WEBIFY_TEST_ORIGIN = origin
  const definitions = await recipes(origin)
  const assets = new Set((await readdir('.output/public', { recursive: true })).map(file => '/' + file))
  const { buildVersion } = JSON.parse(await readFile('.output/public/build-info.json', 'utf8'))
  const manifest = origin + '/_nuxt/builds/meta/' + buildVersion + '.json'
  const sitemap = await fetch(origin + '/sitemap.xml', { redirect: 'error' })
  assert.equal(sitemap.status, 200)
  assert.doesNotMatch(await sitemap.text(), /mode=agent/)
  const { createLab, labLimits, checkVideoIsolation } = await import('./local-session.mjs')
  const { sdkCapabilities } = await import('./recipe-host.mjs')
  const capabilities = new Set([
    ...sdkCapabilities, 'orderedFileSelection', 'authorizedTextInput', 'scopedTextRead', 'pdfParse', 'pdfPageGeometry', 'pageGroups', 'perImageRotation', 'printLayout', 'videoDecode', 'boundedWait',
    'cancelOperation', 'stagedDownload', 'pngStructure', 'sourcePixelComparison', 'artifactGroup', 'spriteConsistency',
    'zipStructure', 'icoStructure', 'inertHtml', 'inertSvg', 'manifestReferences',
    'jpegVerification', 'apngFrames', 'metadataVerification', 'numericFields', 'offlineQrDecode', 'localMemoryEstimate',
  ])
  // This SDK test uses the macOS system decoder for independent HEIF reference
  // pixels. The site's own libheif Worker cannot verify its own selection.
  if (ids.includes('heic-to-jpg') && process.platform === 'darwin') {
    const available = await access('/usr/bin/sips', constants.X_OK).then(() => true, () => false)
    if (available) capabilities.add('heifDecodeVerification')
  }
  if (ids.some(id => definitions.get(id).schemaVersion === '9')) {
    const { checkVideoHost } = await import('./video-verify.mjs')
    checkVideoHost()
    for (const name of ['videoProbe', 'streamCopyVerification', 'loudnessMeasurement']) capabilities.add(name)
  }
  if (ids.includes('audio-trimmer')) {
    const { checkAudioHost } = await import('./audio-recipe.mjs')
    checkAudioHost()
    capabilities.add('audioDecode')
  }
  const lab = await createLab()
  report.browser = lab.browser.version()
  async function trial(id, exercise, { normal = false, outputKind, deviceScaleFactor = 1 } = {}) {
    if (!ids.includes(id)) return
    const tool = tools.find(item => item.id === id)
    const recipe = definitions.get(id)
    const [grant, nav, idle] = recipe.steps
    assert.equal(grant.action, 'check_permissions')
    assert.equal(nav.action, 'navigate')
    const calculator = id === 'local-llm-hardware-calculator'
    assert.equal(idle.state, calculator ? 'completed' : 'idle')
    assert.ok(['2', '3', '4', '5', '6', '7', '8', '9', '10'].includes(recipe.schemaVersion))
    assert.ok(recipe.requiredCapabilities.every(name => capabilities.has(name)), 'missing_host_capability')
    // Only the locally authorized branch grants file capabilities.
    const files = recipe.output.fileExports
    if (files) {
      if (outputKind === undefined) outputKind = recipe.parameters.output.default
      assert.ok(recipe.parameters.output.options.includes(outputKind))
      if (outputKind !== 'data') {
        assert.ok(files.formats.includes(outputKind))
        assert.equal(grant.fileOutput, 'separateDirectory')
        assert.ok(files.requiredCapabilities.every(name => capabilities.has(name)))
        if (outputKind === 'png') assert.ok(files.pngCapabilities.every(name => capabilities.has(name)))
      }
    } else if (id === 'favicon-generator' || id === 'qr-generator') {
      assert.ok(recipe.parameters.output.options.includes(outputKind))
    } else assert.equal(outputKind, undefined)
    const acceptDownloads = recipe.output.type === 'local-file' || Boolean(files && outputKind !== 'data')
    assert.equal(recipe.page.path, '/en' + tool.url)
    const expectedPage = origin + recipe.page.path + (normal ? '' : '?mode=agent')
    const input = await mkdtemp(join(lab.root, 'input-'))
    const workerScript = { 'heic-to-jpg': 'heic', 'compress-image-with-pngdeer': 'pngdeer', 'split-pdf': 'split-pdf', 'pdf-to-image': 'pdf', 'file-text-count': 'pdf' }[id]
    const session = await lab.session({ tool, agent: !normal, mockAnalytics: normal, expectedPage, assets, acceptDownloads, deviceScaleFactor })
    const { page, output, mode, network } = session
    const record = { id, mode, outputKind, deviceScaleFactor, network, downloads: [] }
    report.trials.push(record)
    const audio = recipe.schemaVersion === '10'
    const video = recipe.schemaVersion === '9' || audio
    const frames = id === 'video-frame-extractor'
    const privateInput = !normal && (recipe.schemaVersion === '8' || video)
    if (video && !normal) {
      network.mediaWorkers = 0
      network.ffmpegWasm = 0
      page.on('worker', worker => {
        const url = new URL(worker.url())
        const prefix = audio ? '/_nuxt/audio.worker-' : frames ? '/_nuxt/video-frame.worker-' : '/_nuxt/worker-'
        if (url.origin !== origin || !url.pathname.startsWith(prefix) || !assets.has(url.pathname) || url.search || url.hash) network.rejected++
        network.mediaWorkers++
      })
      page.on('request', request => {
        if (new URL(request.url()).pathname.endsWith('/ffmpeg-core.wasm.gz')) network.ffmpegWasm++
      })
    }
    if (privateInput) {
      await page.addInitScript(() => {
        let attempts = 0
        Object.defineProperty(window, '__clipboardAttempts', { get: () => attempts })
        if (typeof Clipboard === 'undefined') return
        for (const name of ['read', 'readText', 'write', 'writeText']) {
          Object.defineProperty(Clipboard.prototype, name, {
            value() { attempts++; throw new Error('Clipboard access denied') },
          })
        }
      })
    }
    if (recipe.schemaVersion === '5' || workerScript) {
      // Count actual Worker creation separately from script preloads.
      const script = workerScript ?? (id === 'svg-optimizer' ? 'svg-optimize' : 'generator')
      network.workersStarted = 0
      page.on('worker', worker => {
        const url = new URL(worker.url())
        const prefix = script === 'pdf' ? '/_nuxt/pdf.worker.min.' : '/_nuxt/' + script + '.worker-'
        if (id === 'favicon-generator' || url.origin !== origin || !url.pathname.startsWith(prefix)
          || !assets.has(url.pathname) || url.search || url.hash) network.rejected++
        network.workersStarted++
      })
    }
    console.log('Testing', id, mode)
    try {
      assert.equal(await realpath(output), output)
      assert.deepEqual(await readdir(output), [])
      const response = await page.goto(expectedPage, { waitUntil: 'domcontentloaded', timeout: nav.timeoutMs })
      await verifyDocument(response, recipe, mode)
      assert.equal(await page.evaluate(() => window.devicePixelRatio), deviceScaleFactor)
      const root = page.locator('[data-agent-tool]')
      const control = id => root.locator('[data-agent-id="' + id + '"]')
      await root.and(page.locator('[data-agent-state="' + idle.state + '"]')).waitFor({ timeout: idle.timeoutMs })
      const workspace = await root.elementHandle()
      const check = () => {
        session.checkSession()
        assert.equal(page.url(), expectedPage)
      }
      async function identity() {
        check()
        assert.equal(await root.count(), 1)
        const controlsUnique = await root.evaluate((node, initial) => {
          if (node !== initial) throw new Error('Workspace was replaced')
          const ids = Array.from(node.querySelectorAll('[data-agent-id]'), item => item.dataset.agentId)
          return ids.every(Boolean) && new Set(ids).size === ids.length
        }, workspace)
        assert.ok(controlsUnique, 'Expected unique, non-empty control IDs')
        await expectAttributes(root, { tool: id, version: recipe.contractVersion, mode })
        if (!normal) assert.equal(await page.evaluate(() => localStorage.getItem('webify:recent-tools')), null)
      }
      await identity()
      if (video && !normal) {
        assert.equal(await page.locator('.loudness-content, .loudness-offline, .sheet-breadcrumb, .frame-breadcrumb, .mute-breadcrumb').count(), 0)
        assert.equal(response.fromServiceWorker(), false)
        assert.equal(network.mediaWorkers + network.ffmpegWasm, 0, 'Unexpected video prewarming')
        await checkVideoIsolation(page)
      }
      await expectAttributes(root, { state: idle.state, error: null, 'input-revision': 0, 'execution-id': 0 })
      assert.equal(await control('source-file').count(), Number(Boolean(recipe.inputs.file || recipe.inputs.files)))
      if (calculator) {
        const initial = await binding()
        assert.equal(initial['calculation-mode'], recipe.parameters.mode.default)
        assert.equal(initial.outcome, 'models')
      } else await expectNoResult({ root, control })

      // Both a download and a scoped field read must still belong to this task.
      async function binding(button) {
        await identity()
        const { matchRoot, whenApplicable = [] } = recipe.steps.find(step => step.matchRoot)
        const values = {}
        for (const key of [...matchRoot, ...whenApplicable]) {
          const attr = key.replace(/[A-Z]/g, c => '-' + c.toLowerCase())
          values[attr] = await root.getAttribute('data-agent-' + attr)
          if (matchRoot.includes(key)) assert.ok(values[attr], attr)
        }
        await expectAttributes(root, { ...values, state: 'completed', error: null, 'execution-revision': values['input-revision'] })
        await expectAttributes(control('result'), values)
        if (button) await expectAttributes(button, values)
        return values
      }
      async function deliver(button, name, step, verify, preview) {
        assert.ok(acceptDownloads)
        assert.equal((files ?? recipe.output).type, 'local-file')
        assert.equal(step, recipe.steps.find(item => item.action === 'download' && (!frames || item.when === 'zip')))
        assert.ok(step.listenBeforeClick && step.count === 1)
        if (frames) {
          assert.equal(step.target, 'download-zip')
          assert.equal(await button.getAttribute('data-agent-id'), step.target)
          assert.equal(record.downloads.length, 0)
          assert.ok(name.endsWith('.zip'))
        } else assert.ok(!recipe.output.members, 'A group requires separate member authorization')
        if (files || id === 'favicon-generator' || id === 'qr-generator') {
          if (files) assert.equal(step.when, 'fileOutput')
          assert.ok(step.targets.includes('download-' + outputKind))
          assert.equal(record.downloads.length, 0)
          assert.equal(await button.getAttribute('data-agent-id'), 'download-' + outputKind)
          assert.ok(name.endsWith('.' + outputKind))
        }
        if (recipe.schemaVersion !== '2') assert.equal(typeof verify, 'function')
        const { timeoutMs: timeout, generate } = step
        let confirmed
        if (generate) {
          await identity()
          assert.ok(Number.isSafeInteger(preview['input-revision']) && preview['input-revision'] > 0)
          assert.ok(Number.isSafeInteger(preview['execution-id']) && preview['execution-id'] >= 0)
          await expectAttributes(root, { ...preview, state: 'ready', outcome: null, error: null })
        } else {
          confirmed = await binding(button)
          if (recipe.output.missed === 'stop') assert.equal(confirmed.outcome, recipe.output.outcome)
        }
        const deadline = performance.now() + timeout
        let item
        try {
          [item] = await Promise.all([page.waitForEvent('download', { timeout }), button.click({ timeout })])
        }
        catch (cause) {
          // A stalled full-resolution render may never produce a download event.
          // Only cancel this generation, once, in the original document.
          if (generate && cause.name === 'TimeoutError') {
            await identity()
            const cancel = recipe.steps.at(-3).cancelTarget
            if (cancel && await root.getAttribute('data-agent-state') === 'processing') {
              await expectAttributes(root, {
                'execution-revision': preview['input-revision'], 'input-revision': preview['input-revision'],
                'execution-id': preview['execution-id'] + 1,
              })
              await control(cancel).click({ timeout: 2000 })
            }
          }
          throw cause
        }
        const bytes = await saveCheckedFile({
          item, output, name, deadline, limit: recipe.schemaVersion === '2' ? 16 * 1024 * 1024 : labLimits.outputBytes,
          async verify(bytes) {
            assert.ok(item.url().startsWith('blob:' + origin + '/'))
            if (verify) await verify(bytes)
            if (generate) {
              confirmed = await binding(button)
              if (id === 'favicon-generator') assert.equal(confirmed.outcome, outputKind)
              assert.equal(confirmed['input-revision'], String(preview['input-revision']))
              assert.equal(confirmed['execution-id'], String(preview['execution-id'] + 1))
            }
          },
          async check() {
            assert.equal(session.downloads.length, record.downloads.length + 1)
            assert.deepEqual(await binding(button), confirmed)
          },
        })
        record.downloads.push({ bytes: bytes.length })
        return bytes
      }
      async function deliverGroup({ members, requested, verify, check: checkSource }) {
        const split = id === 'split-pdf'
        const numbered = split || frames
        assert.ok(numbered || id === 'sprite-normal-map-generator')
        assert.equal(record.downloads.length, 0)
        const step = recipe.steps.find(item => item.action === 'download')
        assert.ok(step.listenBeforeClick && step.count === 1 && step.per === 'requestedMember')
        const limit = Math.min(recipe.output.maxTotalBytes, labLimits.outputBytes)
        const confirmed = await binding()
        const sizes = new Map()
        let total = 0
        const count = Number(confirmed['output-count'])
        if (numbered) {
          assert.ok(Number.isSafeInteger(count) && count > 0 && count <= recipe.output.members.maxCount)
          if (split) assert.equal(members.length, count)
          else assert.ok(members.length > 0 && members.length <= count && step.when === 'frames')
          assert.equal(step.target, recipe.output.members.target)
        }
        for (const [index, member] of members.entries()) {
          const { button, kind } = member
          assert.equal(member.step, step)
          let size
          if (numbered) {
            const position = frames ? String(member.position) : String(index + 1)
            assert.ok(Number.isSafeInteger(Number(position)) && Number(position) >= 1 && Number(position) <= count)
            assert.equal(kind, recipe.output.members.kind.replace('{position}', position))
            await expectAttributes(button, { id: step.target.replace('{position}', position), position })
            size = Number(await button.getAttribute('data-agent-member-bytes'))
          } else {
            const rule = recipe.output.members.find(item => item.kind === kind)
            assert.ok(rule && step.targets.includes(rule.target))
            if (rule.when === 'sheet') assert.equal(confirmed.outcome, 'sprite_sheet')
            assert.equal(await button.getAttribute('data-agent-id'), rule.target)
            size = Number(confirmed[kind + '-bytes'])
          }
          assert.ok(Number.isSafeInteger(size) && size > 0)
          sizes.set(kind, size)
          total += size
        }
        if (split) assert.equal(total, Number(confirmed['output-bytes']))
        assert.ok(total <= limit, 'resource_limit')
        const deadline = performance.now() + step.timeoutMs
        try {
          const save = split ? savePdfGroup : frames ? saveFrameGroup : saveSpriteGroup
          const group = await save({
            output, members, requested, limit, deadline,
            async receive({ button }, timeout) {
              const [item] = await Promise.all([page.waitForEvent('download', { timeout }), button.click({ timeout })])
              assert.ok(item.url().startsWith('blob:' + origin + '/'))
              return item
            },
            async verify(group) {
              for (const [kind, bytes] of group) assert.equal(bytes.length, sizes.get(kind))
              await verify(group)
            },
            async check(count) {
              await checkSource()
              for (const { button, kind } of members) {
                assert.deepEqual(await binding(button), confirmed)
                if (numbered) await expectAttributes(button, { 'member-bytes': sizes.get(kind) })
              }
              assert.equal(session.downloads.length, count)
            },
          })
          for (const [kind, bytes] of group) record.downloads.push({ kind, bytes: bytes.length })
          return group
        }
        catch (cause) {
          record.deliveryStopped = { savedMembers: cause.saved ?? [], requested }
          throw cause
        }
      }
      // Schema 2 verifies the independently read output after the download step.
      function download(button, name, timeout) {
        assert.equal(recipe.schemaVersion, '2')
        const step = recipe.steps.find(item => item.action === 'download')
        assert.equal(step.timeoutMs, timeout)
        return deliver(button, name, step)
      }
      record.result = await exercise({ page, root, workspace, identity, binding, recipe, control, input, outputKind,
        ...(workerScript && { network, capabilities }),
        ...(acceptDownloads && { output, download, deliver, deliverGroup }), check, files: lab.files, blank: lab.blank })
      await identity()
      assert.equal(session.downloads.length, record.downloads.length)
      assert.equal((await readdir(output)).length, record.downloads.length)
      // Nuxt schedules this request after hydration, sometimes after networkidle.
      // Keep interception active until the browser receives the build manifest.
      await page.waitForFunction(url => performance.getEntriesByName(url).some(entry => entry.responseEnd > 0), manifest)
      // networkidle is a document milestone. Verify a fresh quiet window
      // after normal-page prefetches and after terminating a Worker.
      const deadline = performance.now() + 15000
      await page.waitForLoadState('networkidle', { timeout: 15000 })
      if (normal || record.result?.workerClosed) {
        let attempts
        do {
          attempts = network.httpAttempts
          assert.ok(performance.now() + 500 <= deadline, 'Tool page did not settle')
          await delay(500)
          check()
        } while (attempts !== network.httpAttempts)
      }
      await identity()
      assert.equal(session.downloads.length, record.downloads.length)
      if (!normal) {
        assert.deepEqual(await page.evaluate(() => caches.keys()), [])
        assert.equal(network.socketBlocked, 0)
        if (video) {
          record.isolation = await checkVideoIsolation(page)
          const engine = audio || recipe.requiredCapabilities.includes('videoProbe')
          assert.equal(network.ffmpegWasm > 0, engine)
          assert.equal(network.mediaWorkers > 0, engine || frames)
        }
        if (privateInput) {
          const storage = await page.evaluate(async () => [
            window.__clipboardAttempts, localStorage.length, sessionStorage.length, (await indexedDB.databases()).length,
          ])
          assert.deepEqual(storage, [0, 0, 0, 0])
          record.privateInputChecked = true
        }
      }
      if (normal) {
        assert.equal(network.pixelBlocked, id === 'qr-generator' || calculator ? 0 : 1)
        assert.equal(network.analyticsMocked, calculator || ['compress-image-to-target-size', 'palette-extractor', 'markdown-to-html', 'qr-generator'].includes(id) ? 0 : 1)
      }
      await session.finish()
      if (recipe.schemaVersion === '5') {
        if (id === 'favicon-generator') assert.equal(network.workersStarted, 0)
        else assert.ok(network.workersStarted > 0)
        assert.equal(network.wasmRequests > 0, id === 'sprite-normal-map-generator')
      }
      if (workerScript && record.downloads.length) {
        assert.ok(network.workersStarted > 0)
        if (workerScript === 'pngdeer') assert.ok(network.wasmRequests > 0)
      }
      assert.equal(network.httpAttempts, network.local + network.pixelBlocked + network.analyticsMocked + network.popularityBlocked)
      record.passed = true
    }
    catch (cause) {
      // Preserve the first failure even if shutdown also fails during hydration.
      try { await session.close() }
      catch (shutdown) { throw new AggregateError([cause, shutdown], 'Trial and cleanup both failed', { cause: shutdown }) }
      throw cause
    }
  }
  try {
    if (ids.includes('increase-video-volume')) {
      const { rejectControlledProfile } = await import('./video-loudness.mjs')
      report.controlledProfile = await rejectControlledProfile(lab.browser, origin, definitions.get('increase-video-volume'), checkVideoIsolation)
    }
    if (ids.includes('video-mute')) {
      const { exerciseMute } = await import('./video-mute.mjs')
      await trial('video-mute', exerciseMute)
      await trial('video-mute', exerciseMute, { normal: true })
    }
    if (ids.some(id => ['video-contact-sheet', 'video-frame-extractor'].includes(id))) {
      const { exerciseContactSheet, exerciseFrameExtractor } = await import('./video-sampling.mjs')
      await trial('video-contact-sheet', exerciseContactSheet)
      await trial('video-contact-sheet', exerciseContactSheet, { normal: true })
      for (const scenario of ['auto', 'count', 'interval']) {
        await trial('video-frame-extractor', ctx => exerciseFrameExtractor(ctx, scenario))
      }
      await trial('video-frame-extractor', ctx => exerciseFrameExtractor(ctx, 'auto'), { normal: true })
    }
    for (const id of ['increase-video-volume', 'decrease-video-volume']) {
      if (!ids.includes(id)) continue
      const { exerciseLoudness } = await import('./video-loudness.mjs')
      await trial(id, exerciseLoudness)
      await trial(id, async ({ root, recipe }) => {
        await expectAttributes(root, { 'effective-direction': recipe.parameters.direction.fixed })
        return { initialDirection: recipe.parameters.direction.fixed }
      }, { normal: true })
    }
    if (ids.some(id => ['smart-print', 'save-your-paper', 'chinese-homework-printer'].includes(id))) {
      await (await import('./smart-print.mjs')).runSmartPrint(trial)
    }
    if (ids.includes('local-llm-hardware-calculator')) await (await import('./llm-calculator.mjs')).runCalculator(trial)
    if (ids.includes('qr-generator')) await (await import('./qr-generator.mjs')).runQrGenerator(trial)
    if (ids.includes('word-counter')) await (await import('./text-count.mjs')).runWordCounter(trial)
    if (ids.includes('file-text-count')) await (await import('./file-text-count.mjs')).runFileTextCount(trial)
    if (ids.includes('remove-metadata')) await (await import('./remove-metadata.mjs')).runRemoveMetadata(trial)
    if (ids.includes('markdown-to-html')) await (await import('./markdown-to-html.mjs')).runMarkdownToHtml(trial)
    if (ids.includes('split-pdf')) await (await import('./split-pdf.mjs')).runSplitPdf(trial)
    if (ids.includes('pdf-to-image')) await (await import('./pdf-to-image.mjs')).runPdfToImage(trial)
    if (ids.includes('image-to-pdf')) await (await import('./image-pdf.mjs')).runImagePdf(trial)
    if (ids.includes('heic-to-jpg')) await (await import('./heic.mjs')).runHeic(trial)
    if (ids.includes('compress-image-with-pngdeer')) await (await import('./slimdeer.mjs')).runSlimdeer(trial)
    if (ids.includes('sprite-normal-map-generator')) await (await import('./sprite.mjs')).runSprite(trial)
    if (ids.includes('favicon-generator')) await (await import('./favicon.mjs')).runFavicon(trial)
    if (ids.includes('svg-optimizer')) await (await import('./svg.mjs')).runSvg(trial)
    if (ids.includes('palette-extractor')) await (await import('./palette.mjs')).runPalette(trial)
    if (ids.includes('crop-image')) await (await import('./crop.mjs')).runCrop(trial)
    if (ids.includes('make-picture-black-and-white')) await (await import('./black-white.mjs')).runBlackWhite(trial)
    if (ids.includes('app-icon-alpha-remover')) await (await import('./alpha-icon.mjs')).runAlphaIcon(trial)
    if (ids.includes('compress-image-to-target-size')) await (await import('./target-size.mjs')).runTargetSize(trial)
    if (ids.includes('exif-viewer')) await (await import('./exif-recipe.mjs')).runExif(trial)
    if (ids.includes('audio-trimmer')) await (await import('./audio-recipe.mjs')).runAudio(trial)
    if (ids.includes('video-trimmer')) await (await import('./video-recipe.mjs')).runVideo(trial)
    if (ids.includes('merge-pdf')) await (await import('./merge-recipe.mjs')).runMerge(trial)
    if (ids.includes('resize-image') || ids.includes('convert-image')) await (await import('./image-recipes.mjs')).runImages(trial)
    for (const id of ids.filter(id => id !== 'compress-image')) {
      const trials = report.trials.filter(t => t.id === id && t.passed)
      assert.ok(trials.some(t => t.mode === 'normal'))
      if (['word-counter', 'file-text-count', 'local-llm-hardware-calculator'].includes(id)) {
        assert.ok(trials.some(t => t.mode === 'agent'))
        assert.ok(trials.every(t => !t.downloads.length && t.result && Object.keys(t.result).length))
        if (id === 'file-text-count') assert.ok(trials.some(t => t.mode === 'agent' && t.network.workersStarted > 0))
      } else assert.ok(trials.some(t => t.mode === 'agent' && (id === 'exif-viewer' ? t.result.noMetadataChecked : t.downloads.length)))
      if (id === 'palette-extractor') {
        for (const kind of definitions.get(id).parameters.output.options) {
          assert.ok(trials.some(t => t.mode === 'agent' && t.outputKind === kind && t.downloads.length === (kind === 'data' ? 0 : 1)))
        }
      }
      if (id === 'sprite-normal-map-generator') {
        assert.ok(trials.some(t => t.mode === 'agent' && t.downloads.length > 1 && t.downloads.some(m => m.kind === 'normal')))
      }
      if (id === 'favicon-generator' || id === 'qr-generator') {
        for (const kind of id === 'qr-generator' ? ['png', 'svg'] : ['zip', 'ico']) assert.ok(trials.some(t => t.mode === 'agent' && t.outputKind === kind && t.downloads.length === 1))
      }
      if (definitions.get(id).schemaVersion === '6') {
        assert.ok(trials.some(t => t.mode === 'agent' && t.result.cancelled && t.result.workerClosed && !t.downloads.length))
      }
      if (id === 'video-trimmer') {
        for (const stop of ['cancelled', 'timedOut']) {
          assert.ok(trials.some(t => t.mode === 'agent' && t.result[stop] && t.result.workerClosed && !t.downloads.length))
        }
      }
    }
    if (ids.includes('compress-image')) {
      const { verifyRemoteRecipe } = await import('./remote-recipe.mjs')
      report.compression = await verifyRemoteRecipe(definitions.get('compress-image'), { testStale: true })
    }
  }
  finally { await lab.close() }
}

try {
  await withLocalWorker(run, { mcp: true, analytics: true })
  report.passed = true
}
finally { await writeFile(join(directory, 'results.json'), JSON.stringify(report, null, 2) + '\n') }
