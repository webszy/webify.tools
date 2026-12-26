import assert from 'node:assert/strict'
import test from 'node:test'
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
  assert.equal(lookup.outputSchema.properties.recipe.properties.recipeVersion.const, '1.0.0')
  assert.equal(lookup.outputSchema.properties.recipe.properties.steps.minItems, 12)
  assert.doesNotMatch(JSON.stringify(result.tools), /check_permissions|verify_file/)
  for (const tool of result.tools) {
    assert.equal(tool.inputSchema.additionalProperties, false)
    assert.equal(tool.outputSchema.additionalProperties, false)
    assert.equal(tool.inputSchema.properties.locale.default, 'en')
    assert.deepEqual(tool.inputSchema.properties.locale.enum, ['en', 'zh-cn', 'zh-tw', 'ja', 'es'])
    assert.deepEqual(tool.annotations, { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false })
  }
})

test('disabled, disallowed and invalid transport requests fail before reading', async () => {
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
