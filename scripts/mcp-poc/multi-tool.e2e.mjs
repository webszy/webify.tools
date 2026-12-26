import assert from 'node:assert/strict'
import { lstat, mkdtemp, readFile, realpath, readdir, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { getExecutionRecipe, validateExecutionRecipe } from '../../app/agent/recipe.ts'
import { discoverable, registeredTools } from '../../app/agent/registry.ts'
import { tools } from '../../app/data/tools.ts'
import { canonicalOrigin, evidenceDirectory } from '../lib/local-e2e.mjs'
import { withLocalWorker } from '../lib/local-worker.mjs'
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
    assert.equal(root.querySelectorAll('[data-agent-id="source-file"]').length, 1)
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
  const sitemap = await fetch(origin + '/sitemap.xml', { redirect: 'error' })
  assert.equal(sitemap.status, 200)
  assert.doesNotMatch(await sitemap.text(), /mode=agent/)
  const { createLab } = await import('./local-session.mjs')
  const { sdkCapabilities } = await import('./recipe-host.mjs')
  const capabilities = new Set([...sdkCapabilities, 'orderedFileSelection', 'scopedTextRead', 'pdfParse', 'videoDecode', 'boundedWait', 'cancelOperation'])
  const lab = await createLab()
  report.browser = lab.browser.version()
  async function trial(id, exercise, { normal = false } = {}) {
    if (!ids.includes(id)) return
    const tool = tools.find(item => item.id === id)
    const recipe = definitions.get(id)
    const [grant, nav, idle] = recipe.steps
    assert.equal(grant.action, 'check_permissions')
    assert.equal(nav.action, 'navigate')
    assert.equal(idle.state, 'idle')
    assert.equal(recipe.schemaVersion, '2')
    assert.ok(recipe.requiredCapabilities.every(name => capabilities.has(name)))
    assert.equal(recipe.page.path, '/en' + tool.url)
    const expectedPage = origin + recipe.page.path + (normal ? '' : '?mode=agent')
    const input = await mkdtemp(join(lab.root, 'input-'))
    const session = await lab.session({ tool, agent: !normal, mockAnalytics: normal, expectedPage, assets })
    const { page, output, mode, network } = session
    const record = { id, mode, network, downloads: [] }
    report.trials.push(record)
    console.log('Testing', id, mode)
    try {
      assert.equal(await realpath(output), output)
      assert.deepEqual(await readdir(output), [])
      const response = await page.goto(expectedPage, { waitUntil: 'domcontentloaded', timeout: nav.timeoutMs })
      await verifyDocument(response, recipe, mode)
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
      await expectAttributes(root, { state: idle.state, error: null, 'input-revision': 0, 'execution-id': 0 })
      assert.equal(await control('source-file').count(), 1)
      await expectNoResult({ root, control })

      // Both a download and a scoped field read must still belong to this task.
      async function binding(button) {
        await identity()
        const keys = recipe.steps.find(step => step.matchRoot).matchRoot
        const values = {}
        for (const key of keys) {
          const attr = key.replace(/[A-Z]/g, c => '-' + c.toLowerCase())
          values[attr] = await root.getAttribute('data-agent-' + attr)
          assert.ok(values[attr], attr)
        }
        await expectAttributes(root, { ...values, state: 'completed', error: null, 'execution-revision': values['input-revision'] })
        await expectAttributes(control('result'), values)
        if (button) await expectAttributes(button, values)
        return values
      }
      async function download(button, name, timeout = 30000) {
        assert.equal(recipe.output.type, 'local-file')
        assert.equal(basename(name), name)
        assert.match(name, /^[\w-]+\.[a-z0-9]+$/i)
        const confirmed = await binding(button)
        const deadline = performance.now() + timeout
        const [item] = await Promise.all([page.waitForEvent('download', { timeout }), button.click({ timeout })])
        assert.ok(item.url().startsWith('blob:' + origin + '/'))
        let timer
        try {
          const expired = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Download did not complete')), Math.max(0, deadline - performance.now()))
          })
          assert.equal(await Promise.race([item.failure(), expired]), null)
        }
        finally { clearTimeout(timer) }
        const file = await item.path()
        const info = await lstat(file)
        assert.ok(info.isFile() && info.size > 0 && info.size <= 16 * 1024 * 1024)
        const buffer = await readFile(file)
        assert.deepEqual(await binding(button), confirmed)
        const target = join(output, name)
        await writeFile(target, buffer, { flag: 'wx', mode: 0o600 })
        assert.deepEqual(await readFile(target), buffer)
        record.downloads.push({ bytes: buffer.length })
        return buffer
      }
      record.result = await exercise({ page, root, workspace, identity, binding, recipe, control, input, output, download, check, files: lab.files, blank: lab.blank })
      await identity()
      assert.equal(session.downloads.length, record.downloads.length)
      assert.equal((await readdir(output)).length, record.downloads.length)
      // networkidle is a document milestone. A reset can reveal links and
      // schedule another round of Nuxt prefetches after it already fired.
      const deadline = performance.now() + 15000
      await page.waitForLoadState('networkidle', { timeout: 15000 })
      if (normal) {
        let attempts
        do {
          attempts = network.httpAttempts
          assert.ok(performance.now() + 500 <= deadline, 'Normal page did not settle')
          await delay(500)
          check()
        } while (attempts !== network.httpAttempts)
      }
      await identity()
      assert.equal(session.downloads.length, record.downloads.length)
      if (!normal) {
        assert.deepEqual(await page.evaluate(() => caches.keys()), [])
        assert.equal(network.socketBlocked, 0)
      }
      if (normal) {
        assert.equal(network.pixelBlocked, 1)
        assert.equal(network.analyticsMocked, 1)
      }
      await session.finish()
      assert.equal(network.httpAttempts, network.local + network.pixelBlocked + network.analyticsMocked + network.popularityBlocked)
      record.passed = true
    }
    finally { await session.close() }
  }
  try {
    if (ids.includes('exif-viewer')) await (await import('./exif-recipe.mjs')).runExif(trial)
    if (ids.includes('video-trimmer')) await (await import('./video-recipe.mjs')).runVideo(trial)
    if (ids.includes('merge-pdf')) await (await import('./merge-recipe.mjs')).runMerge(trial)
    if (ids.includes('resize-image') || ids.includes('convert-image')) await (await import('./image-recipes.mjs')).runImages(trial)
    for (const id of ids.filter(id => id !== 'compress-image')) {
      const trials = report.trials.filter(t => t.id === id && t.passed)
      assert.ok(trials.some(t => t.mode === 'normal'))
      assert.ok(trials.some(t => t.mode === 'agent' && (id === 'exif-viewer' ? t.result.noMetadataChecked : t.downloads.length)))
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
