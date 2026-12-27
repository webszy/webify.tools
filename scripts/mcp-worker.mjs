import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { getExecutionRecipe, validateExecutionRecipe } from '../app/agent/recipe.ts'
import { registeredTools, discoverable } from '../app/agent/registry.ts'
import { supportedLocales } from '../app/config/locales.ts'
import { mcpPrompt } from '../app/i18n/mcp.ts'
import { listTools } from '../server/services/mcp/catalog.ts'
import { JSDOM } from 'jsdom'
import { withLocalWorker } from './lib/local-worker.mjs'
import { checkRejectedRequests } from './lib/mcp-negative.mjs'

const modernProtocol = '2026-07-28'
const execute = process.argv.includes('--execute')
const list = 'webify_list_tools'
const lookup = 'webify_get_execution_recipe'
const toolId = 'compress-image'
const report = {}
const dir = '.cache/mcp-phase7'
await mkdir(dir, { recursive: true })
const bytes = value => Buffer.byteLength(JSON.stringify(value))
const endpoint = origin => new URL('/api/mcp', origin)

// Observe the real transport without intercepting or rewriting any protocol messages.
async function connect(origin, mode) {
  const legacy = mode === 'legacy'
  const protocol = legacy ? '2025-11-25' : modernProtocol
  const calls = []
  const client = new Client({ name: 'webify-local-test', version: '1' }, { versionNegotiation: { mode } })
  const transport = new StreamableHTTPClientTransport(endpoint(origin), {
    fetch: async (url, options) => {
      const request = new Request(url, { ...options, redirect: 'error' })
      assert.equal(request.url, endpoint(origin).href)
      const body = request.method === 'POST' ? await request.clone().json() : {}
      const params = body.params
      if (body.method === 'tools/call') {
        assert.ok([lookup, list].includes(params.name))
        assert.ok(Object.keys(params.arguments).every(key => ['toolId', 'locale'].includes(key)))
        if (execute) assert.deepEqual(params.arguments, { toolId })
      }
      if (!legacy) {
        assert.equal(request.headers.get('mcp-protocol-version'), protocol)
        assert.equal(params._meta['io.modelcontextprotocol/protocolVersion'], protocol)
        assert.equal(request.headers.get('mcp-method'), body.method)
        if (params.name) assert.equal(request.headers.get('mcp-name'), params.name)
      }
      const response = await fetch(request)
      const size = (await response.clone().arrayBuffer()).byteLength
      const status = request.method === 'GET' ? 405 : body.method === 'notifications/initialized' ? 202 : 200
      const type = response.headers.get('content-type')?.split(';')[0]
      calls.push({ method: body.method ?? 'GET', tool: params?.name, locale: params?.arguments?.locale, status: response.status, type, size })
      assert.equal(response.status, status)
      assert.ok(!response.headers.has('mcp-session-id') && !response.headers.has('set-cookie'))
      if (status === 200) assert.equal(type, legacy ? 'text/event-stream' : 'application/json')
      if (status === 202) assert.equal(size, 0)
      if (status === 405) assert.equal(response.headers.get('allow'), 'POST')
      return response
    },
  })
  async function call(name, args) {
    const result = await client.callTool({ name, arguments: args })
    assert.ok(!result.isError && result.structuredContent)
    const data = result.structuredContent
    if (legacy) assert.deepEqual(result.content, [{ type: 'text', text: JSON.stringify(data) }])
    else assert.deepEqual(result.content, [])
    if (name === lookup) {
      const expected = getExecutionRecipe(args.toolId, args.locale ?? 'en')
      assert.ok(expected.ok)
      assert.deepEqual(validateExecutionRecipe(data.recipe), expected)
      assert.deepEqual(data, { url: 'https://webify.tools' + expected.recipe.page.path + '?mode=agent', recipe: expected.recipe })
    }
    return data
  }
  try {
    await client.connect(transport)
    assert.equal(client.getNegotiatedProtocolVersion(), protocol)
    const info = client.getServerVersion()
    assert.equal(info.name, 'webify')
    assert.equal(info.title, 'Webify MCP')
    assert.equal(info.version, '0.1.0')
    assert.match(info.description, /authorized browser/)
    assert.deepEqual(client.getServerCapabilities(), { tools: {} })
    assert.equal(calls[0].method, legacy ? 'initialize' : 'server/discover')
    if (legacy) assert.equal(calls[1].method, 'notifications/initialized')
    const evidence = report[protocol] = { info, calls }
    if (execute) {
      const { recipe } = await call(lookup, { toolId })
      assert.deepEqual(calls.map(c => c.method), ['server/discover', 'tools/call'])
      return recipe
    }
    const { tools } = await client.listTools()
    assert.deepEqual(tools.map(t => t.name), [list, lookup])
    for (const tool of tools) {
      assert.equal(tool.inputSchema.additionalProperties, false)
      assert.equal(tool.outputSchema.additionalProperties, false)
      assert.deepEqual(tool.annotations, { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false })
    }
    const cards = await call(list, {})
    const ids = registeredTools.filter(({ entry }) => discoverable(entry.status, true)).map(({ entry }) => entry.toolId)
    assert.deepEqual(cards.tools.map(t => t.toolId).sort(), ids.sort())
    evidence.recipes = {}
    for (const item of cards.tools) {
      if (item.toolId === toolId) continue
      const data = await call(lookup, { toolId: item.toolId })
      assert.equal(item.url, data.url)
      evidence.recipes[item.toolId] = bytes(data.recipe)
    }
    const card = cards.tools.find(item => item.toolId === toolId)
    assert.equal(card.name, 'Compress Image')
    assert.equal(card.executionMode, 'local-browser')
    assert.equal(card.agentModeSupported, true)
    assert.ok(!('recipe' in card))
    for (const { code } of supportedLocales) {
      const data = await call(lookup, code === 'en' ? { toolId } : { toolId, locale: code })
      if (code === 'en') {
        assert.equal(card.url, data.url)
        evidence.structuredBytes = { cards: bytes(cards), lookup: bytes(data), recipe: bytes(data.recipe) }
        evidence.card = card
      }
    }
  }
  finally { await client.close() }
}

async function disabled(origin) {
  // Disabled Workers reject before reading the body. Unread bytes can reset
  // workerd's next proxy request. http.test.ts checks rejection with a body.
  const response = await fetch(endpoint(origin), { method: 'POST' })
  assert.equal(response.status, 404)
  assert.equal((await response.json()).error.message, 'mcp_disabled')
  report.disabled = response.status
}

async function checkPage(origin, path, expected) {
  const response = await fetch(origin + path, { redirect: 'error' })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /^text\/html/)
  const html = await response.text()
  if (expected) assert.ok(expected.test(html), path + ' SSR marker missing')
  return html
}

async function checkCounters(origin, run) {
  async function counts() {
    const response = await fetch(origin + '/api/tool-stats')
    assert.equal(response.status, 200)
    return response.json()
  }
  const before = await counts()
  const result = await run(origin)
  assert.deepEqual(await counts(), before)
  return result
}

async function enabled(origin) {
  const recipe = await connect(origin, 'auto')
  if (execute) {
    // Close the MCP client before generating any local file or choosing parameters.
    process.env.WEBIFY_TEST_ORIGIN = origin
    const { verifyRemoteRecipe } = await import('./mcp-poc/remote-recipe.mjs')
    report.chrome = await verifyRemoteRecipe(recipe)
  }
  else {
    await connect(origin, 'legacy')
    const intro = JSDOM.fragment(await checkPage(origin, '/en/mcp')).querySelector('article.mcp-page')
    assert.equal(intro.querySelector('h1').textContent.trim(), 'Webify MCP Your AI agent. Your browser. Your files.')
    assert.equal(intro.querySelector('[data-mcp-prompt]').textContent, mcpPrompt)
    assert.deepEqual([...intro.querySelectorAll('[data-mcp-tool]')].map(link => link.dataset.mcpTool).sort(),
      listTools('en', false).tools.map(card => card.toolId).sort())
    await checkPage(origin, new URL(report[modernProtocol].card.url).pathname, /data-agent-mode="normal"/)
    assert.equal((await fetch(origin + '/api/me')).status, 404)
    report.pages = ['intro', 'normal', 'business-off']
  }
}

if (!execute) await withLocalWorker(disabled)
await withLocalWorker(origin => checkCounters(origin, enabled), { mcp: true })
// The two SDK enumerations grow with the registry. Run the complete rejection
// and concurrency suite in a fresh local Worker with the same rate limits.
if (!execute) {
  report.negative = await withLocalWorker(origin => checkCounters(origin, checkRejectedRequests), { mcp: true })
}
report.countersUnchanged = true
const path = dir + (execute ? '/chain.json' : '/worker.json')
await writeFile(path, JSON.stringify(report, null, 2) + '\n')
console.log('MCP verification passed', path)
