import assert from 'node:assert/strict'
import test from 'node:test'
import { getExecutionRecipe } from '~~/app/agent/recipe'
import { registeredTools, discoverable, type Compatibility } from '~~/app/agent/registry'
import { supportedLocales } from '~~/app/config/locales'
import publicTools from '~~/app/data/mcp-public-tools.generated.json' with { type: 'json' }
import { serveMcp, serveWorkerMcp } from './http'
import { legacy, modern } from './server'

const config = { enabled: true, maxBodyBytes: 16384, timeoutMs: 5000 }
const endpoint = 'http://127.0.0.1:8080/api/mcp'
const headers = { 'content-type': 'application/json', 'accept': 'application/json, text/event-stream' }
const meta = {
  'io.modelcontextprotocol/protocolVersion': modern,
  'io.modelcontextprotocol/clientInfo': { name: 'test', version: '1' },
  'io.modelcontextprotocol/clientCapabilities': {},
}
const list = { jsonrpc: '2.0', id: 7, method: 'tools/list', params: { _meta: meta } }

function post(message: unknown, extra: Record<string, string> = {}) {
  return new Request(endpoint, { method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify(message) })
}

const listHeaders = { 'mcp-protocol-version': modern, 'mcp-method': 'tools/list' }

test('plain GET gives localized setup instructions without starting an MCP session', async () => {
  const allow = { async limit() { return { success: true } } }
  const worker = { NUXT_MCP_ENABLED: 'true', MCP_TRAFFIC: allow, MCP_CLIENT: allow }
  for (const [accept, language, expected] of [
    ['*/*', 'fr', 'en'],
    ['text/html,application/xhtml+xml,*/*;q=0.8', 'zh-CN,zh;q=0.9', 'zh-cn'],
    ['text/plain', 'zh-Hant-TW', 'zh-tw'],
    ['text/plain', 'en;q=0.2,ja-JP;q=0.8', 'ja'],
    ['text/plain', 'zh;q=0,es-MX', 'es'],
  ] as const) {
    const request = new Request(endpoint, { headers: { accept, 'accept-language': language } })
    const response = await serveWorkerMcp(request, worker)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('content-language'), expected)
    assert.equal(response.headers.get('content-type'), 'text/plain; charset=utf-8')
    assert.equal(response.headers.get('cache-control'), 'private, no-store, no-transform')
    assert.equal(response.headers.get('x-robots-tag'), 'noindex')
    assert.ok(!response.headers.has('mcp-session-id') && !response.headers.has('set-cookie'))
    const text = await response.text()
    assert.ok(text.includes('codex mcp add webify --url https://webify.tools/api/mcp\ncodex mcp list'))
    assert.match(text, /webify_list_tools.*webify_get_execution_recipe/)
    assert.ok(text.includes(`https://webify.tools/${expected}/mcp`))
    assert.doesNotMatch(text, /127\.0\.0\.1|<script/)
  }
})

test('GET instructions respect access controls and never replace a protocol response', async () => {
  const get = (headers: HeadersInit = {}) => new Request(endpoint, { headers })
  assert.equal((await serveMcp(get(), config)).status, 200)
  assert.equal((await serveMcp(get(), { ...config, enabled: false })).status, 404)
  assert.equal((await serveMcp(get({ origin: 'https://example.invalid' }), config)).status, 403)
  const deny = { async limit() { return { success: false } } }
  assert.equal((await serveWorkerMcp(get(), { NUXT_MCP_ENABLED: true, MCP_TRAFFIC: deny, MCP_CLIENT: deny })).status, 429)
  for (const request of [
    get({ accept: 'text/event-stream' }), get({ accept: 'text/html, Text/Event-Stream, */*' }),
    get({ accept: 'application/json' }), get({ accept: 'text/plain;q=0, */*' }),
    get({ 'last-event-id': 'private-marker' }), get({ 'mcp-protocol-version': legacy }),
    new Request(endpoint + '?file=private-marker'), new Request(endpoint, { method: 'DELETE' }),
  ]) {
    const response = await serveMcp(request, config)
    assert.equal(response.status, 405)
    assert.equal(response.headers.get('allow'), 'POST')
    assert.deepEqual(await response.json(), { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'method_not_allowed' } })
  }
})

test('Worker limits both budgets before body reads and fails closed', async () => {
  const enabled = { NUXT_MCP_ENABLED: 'true' }
  const keys: string[] = []
  const allow = { async limit({ key }: { key: string }) {
    keys.push(key)
    return { success: true }
  } }
  const deny = { async limit() { return { success: false } } }
  const broken = { async limit(): Promise<never> { throw new Error('private detail') } }
  const valid = { ...enabled, MCP_TRAFFIC: allow, MCP_CLIENT: allow }
  for (const [env, status] of [
    [{}, 404], [enabled, 503], [{ ...valid, MCP_CLIENT: broken }, 503],
    [{ ...valid, MCP_TRAFFIC: deny }, 429], [{ ...valid, MCP_CLIENT: deny }, 429],
  ] as const) {
    const request = post(list, listHeaders)
    const response = await serveWorkerMcp(request, env)
    assert.equal(response.status, status)
    assert.equal(request.bodyUsed, false)
    assert.equal(response.headers.get('cache-control'), 'private, no-store, no-transform')
    assert.doesNotMatch(await response.text(), /private detail/)
  }
  keys.length = 0
  const request = post(list, { ...listHeaders, 'cf-connecting-ip': '192.0.2.1', 'x-forwarded-for': '192.0.2.2' })
  assert.equal((await serveWorkerMcp(request, valid)).status, 200)
  assert.deepEqual(keys, ['webify-mcp', '192.0.2.1'])
  const stalled = { async limit(): Promise<never> { return new Promise(() => {}) } }
  const delayed = post(list, listHeaders)
  assert.equal((await serveWorkerMcp(delayed, { ...valid, MCP_CLIENT: stalled, NUXT_MCP_TIMEOUT_MS: 10 })).status, 408)
  assert.equal(delayed.bodyUsed, false)
})

test('Worker transport rejections discard bounded bytes without decoding or dispatching them', async () => {
  const allow = { async limit() { return { success: true } } }
  const worker = { NUXT_MCP_ENABLED: 'true', MCP_TRAFFIC: allow, MCP_CLIENT: allow }
  for (const [extra, expected] of [
    [{ origin: 'null' }, 403],
    [{ 'content-type': 'multipart/form-data' }, 415],
    [{ accept: 'application/json, text/event-stream;q=0' }, 406],
  ] as const) {
    const request = new Request(endpoint, { method: 'POST', headers: { ...headers, ...extra }, body: new Uint8Array([255]) })
    const response = await serveWorkerMcp(request, worker)
    assert.equal(response.status, expected)
    assert.ok(request.bodyUsed && !request.body?.locked)
  }
  let cancelled = false
  const body = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(65)) },
    cancel() { cancelled = true },
  })
  const request = new Request(endpoint, { method: 'POST', headers: { ...headers, accept: '*/*' }, body, duplex: 'half' } as RequestInit)
  assert.equal((await serveWorkerMcp(request, { ...worker, NUXT_MCP_MAX_BODY_BYTES: 64 })).status, 406)
  assert.ok(cancelled && !body.locked)
})

test('strict, localized discovery schemas only describe the two anonymous queries', async () => {
  const request = post(list, { ...listHeaders, origin: new URL(endpoint).origin })
  const response = await serveMcp(request, config)
  assert.equal(response.status, 200)
  assert.ok(request.bodyUsed)
  const { result } = await response.json()
  const [catalog, lookup] = result.tools
  assert.equal(catalog.name, 'webify_list_tools')
  assert.equal(lookup.name, 'webify_get_execution_recipe')
  assert.deepEqual(Object.keys(catalog.inputSchema.properties), ['locale'])
  assert.deepEqual(Object.keys(lookup.inputSchema.properties), ['toolId', 'locale'])
  assert.deepEqual(lookup.inputSchema.required, ['toolId'])
  assert.deepEqual(lookup.outputSchema.required, ['url', 'recipe'])
  const branches = lookup.outputSchema.properties.recipe.oneOf
  const published = registeredTools.filter(({ entry }) => discoverable(entry.status, true))
  assert.equal(branches.length, published.length)
  for (const [index, { entry }] of published.entries()) {
    const { properties } = branches[index]
    assert.equal(properties.toolId.const, entry.toolId)
    assert.equal(properties.schemaVersion.const, entry.schemaVersion)
    assert.equal(properties.recipeVersion.const, entry.recipeVersion)
    assert.equal(properties.contractVersion.const, entry.contractVersion)
    if (entry.schemaVersion === '1') assert.equal(properties.steps.minItems, 12)
    assert.equal(properties.steps.minItems, properties.steps.maxItems)
  }
  assert.doesNotMatch(JSON.stringify(result.tools), /check_permissions|verify_file/)
  for (const tool of result.tools) {
    assert.equal(tool.inputSchema.additionalProperties, false)
    assert.equal(tool.outputSchema.additionalProperties, false)
    assert.equal(tool.inputSchema.properties.locale.default, 'en')
    assert.deepEqual(tool.inputSchema.properties.locale.enum, supportedLocales.map(item => item.code))
    assert.deepEqual(tool.annotations, { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false })
  }
})

test('disabled, disallowed and invalid transport requests fail before reading', async () => {
  const disabledPost = post({})
  const disabledResponse = await serveWorkerMcp(disabledPost, { NUXT_MCP_ENABLED: 'false' })
  assert.equal(disabledResponse.status, 404)
  assert.equal((await disabledResponse.json()).error.message, 'mcp_disabled')
  assert.equal(disabledPost.bodyUsed, false)
  for (const enabled of [undefined, false, 'false', 1, '1']) {
    const request = post(list)
    assert.equal((await serveMcp(request, { ...config, enabled })).status, 404)
    assert.equal(request.bodyUsed, false)
  }
  const foreign = post(list, { origin: 'https://example.invalid' })
  assert.equal((await serveMcp(foreign, config)).status, 403)
  assert.equal(foreign.bodyUsed, false)
  assert.equal((await serveMcp(post(list, listHeaders), { ...config, maxBodyBytes: 64 })).status, 413)
  const overdeclared = post(list, { ...listHeaders, 'content-length': '16385' })
  assert.equal((await serveMcp(overdeclared, config)).status, 413)
  assert.ok(overdeclared.bodyUsed && !overdeclared.body?.locked)
  let cancelled = false
  const stream = new ReadableStream({ cancel() { cancelled = true } })
  const slow = new Request(endpoint, { method: 'POST', body: stream, headers, duplex: 'half' } as RequestInit)
  assert.equal((await serveMcp(slow, { ...config, timeoutMs: 5 })).status, 408)
  assert.ok(cancelled && !stream.locked)
})

test('SDK version negotiation keeps legacy and modern requests separate', async () => {
  const response = await serveMcp(post({
    jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-06-18', clientInfo: { name: 'old', version: '1' }, capabilities: {} },
  }), config)
  assert.equal(response.status, 200)
  assert.match(await response.text(), /"protocolVersion":"2025-11-25"/)
  const plain = { ...list, params: {} }
  for (const message of [
    post(plain), post(plain, listHeaders), post(plain, { 'mcp-protocol-version': '2025-06-18' }),
    post(list, { 'mcp-protocol-version': legacy }), post(list, { 'mcp-protocol-version': modern }),
    post(list, { ...listHeaders, 'mcp-method': 'server/discover' }),
  ]) {
    assert.equal((await serveMcp(message, config)).status, 400)
  }
  const followUp = await serveMcp(post(plain, { 'mcp-protocol-version': legacy }), config)
  assert.equal(followUp.status, 200)
  assert.match(followUp.headers.get('content-type')!, /^text\/event-stream/)
  assert.match(await followUp.text(), /webify_list_tools/)
})

test('Codex correlation fields are bounded, never echoed and only accepted outside tool arguments', async () => {
  const uuid = '01900000-0000-7000-8000-000000000001'
  const turn = {
    session_id: uuid, thread_id: uuid, turn_id: uuid, model: 'sample-model', reasoning_effort: 'medium',
    thread_source: 'user', turn_trigger: 'exec', sandbox: 'test', sandbox_mode: 'read-only',
    auto_review_enabled: false, node_repl_auto_review_required: false, node_repl_disabled: true,
    turn_started_at_unix_ms: 1000, codex_version: '0.177.3',
  }
  const trace = {
    'progressToken': 1, 'threadId': uuid, 'sessionId': uuid, 'windowId': 'test-window',
    'callId': 'test-call', 'itemId': 'test-item', 'x-codex-turn-metadata': turn,
  }
  const headers = { 'mcp-protocol-version': legacy }
  const query = (_meta: object, args: object = { locale: 'en' }) => serveMcp(post({
    jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'webify_list_tools', arguments: args, _meta },
  }, headers), config)
  const result = await query(trace)
  assert.equal(result.status, 200)
  const text = await result.text()
  assert.match(text, /compress-image/)
  assert.doesNotMatch(text, /01900000|test-window|sample-model|test-call|test-item/)
  for (const invalid of [
    { ...trace, file: 'extra' }, { ...trace, itemId: '/private/data' }, { ...trace, sessionId: 'not-an-id' },
    { ...trace, 'x-codex-turn-metadata': { ...turn, quality: 65 } },
    { ...trace, 'x-codex-turn-metadata': { ...turn, model: 'https://example.invalid' } },
  ]) assert.equal((await query(invalid)).status, 400)
  assert.match(await (await query(trace, { threadId: uuid })).text(), /invalid_arguments/)
  assert.equal((await serveMcp(post({ ...list, params: { _meta: trace } }, headers), config)).status, 400)
})

async function query(name?: string, args = {}, url = 'https://webify.tools/api/mcp') {
  const allow = { async limit() { return { success: true } } }
  const env = { NUXT_MCP_ENABLED: 'true', MCP_TRAFFIC: allow, MCP_CLIENT: allow }
  const message = name ? { ...list, method: 'tools/call', params: { _meta: meta, name, arguments: args } } : list
  const request = new Request(url, {
    method: 'POST', body: JSON.stringify(message),
    headers: { ...headers, ...listHeaders, ...name && { 'mcp-method': 'tools/call', 'mcp-name': name } },
  })
  const response = await serveWorkerMcp(request, env)
  assert.equal(response.status, 200)
  return (await response.json()).result
}

test('the public Worker serves matching schemas, cards and recipes for the published directory', async () => {
  const [catalog, lookup] = (await query()).tools
  const { items, maxItems } = catalog.outputSchema.properties.tools
  const { recipe } = lookup.outputSchema.properties
  const cardSchemas = items.oneOf ?? [items]
  const recipeSchemas = recipe.oneOf ?? [recipe]
  const cards = (await query('webify_list_tools')).structuredContent.tools
  for (const size of [maxItems, cards.length, cardSchemas.length, recipeSchemas.length]) {
    assert.equal(size, publicTools.en.length)
  }
  for (const [index, toolId] of publicTools.en.entries()) {
    const expected = getExecutionRecipe(toolId, 'en')
    assert.ok(expected.ok)
    assert.equal(cardSchemas[index].properties.toolId.const, toolId)
    assert.equal(cards[index].toolId, toolId)
    const schema = recipeSchemas[index].properties
    assert.equal(schema.toolId.const, toolId)
    assert.equal(schema.schemaVersion.const, expected.recipe.schemaVersion)
    assert.equal(schema.steps.minItems, expected.recipe.steps.length)
    assert.equal(schema.steps.maxItems, expected.recipe.steps.length)
    const result = await query('webify_get_execution_recipe', { toolId })
    assert.deepEqual(result.structuredContent, { recipe: expected.recipe, url: cards[index].url })
  }
})

test('a public Worker URL never publishes local, implemented or disabled adapters', async (t) => {
  // Simulate a rollback to a single published adapter even when the full registry is live.
  for (const { entry } of registeredTools) {
    if (entry.toolId === 'compress-image') continue
    const original = entry.status
    t.after(() => { Reflect.set(entry, 'status', original) })
    const status: Compatibility = entry.toolId === 'resize-image' ? 'implemented'
      : entry.toolId === 'merge-pdf' ? 'disabled' : 'locally_verified'
    assert.ok(Reflect.set(entry, 'status', status))
  }
  const local: { toolId: string }[] = (await query('webify_list_tools', {}, endpoint)).structuredContent.tools
  assert.ok(local.some(card => card.toolId === 'convert-image'))
  for (const toolId of ['resize-image', 'merge-pdf']) {
    assert.ok(!local.some(card => card.toolId === toolId))
    const result = await query('webify_get_execution_recipe', { toolId }, endpoint)
    assert.equal(result.isError, true)
    assert.equal(result.content[0].text, 'unsupported_tool')
  }
  const schema = (await query()).tools[1].outputSchema.properties.recipe.properties
  assert.equal(schema.schemaVersion.const, '1')
  assert.equal(schema.steps.minItems, 12)
  const cards = (await query('webify_list_tools')).structuredContent.tools
  assert.equal(cards.length, 1)
  assert.equal(cards[0].toolId, 'compress-image')
  for (const { entry: { toolId } } of registeredTools) {
    if (toolId === 'compress-image') continue
    const result = await query('webify_get_execution_recipe', { toolId })
    assert.equal(result.isError, true)
    assert.equal(result.content[0].text, 'unsupported_tool')
  }
})
