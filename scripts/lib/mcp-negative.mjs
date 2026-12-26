import assert from 'node:assert/strict'
import { CLIENT_CAPABILITIES_META_KEY, CLIENT_INFO_META_KEY, PROTOCOL_VERSION_META_KEY } from '@modelcontextprotocol/client'
import { supportedLocales } from '../../app/config/locales.ts'
import { getExecutionRecipe } from '../../app/agent/recipe.ts'
import { localOrigin } from './local-e2e.mjs'

const version = '2026-07-28'
const list = 'webify_list_tools'
const lookup = 'webify_get_execution_recipe'
const toolId = 'compress-image'
const marker = 'MCP_CANARY_67239'
const encoded = Buffer.from(marker).toString('base64')

// Raw HTTP exercises malformed requests that an official client would never send.
// Keep the original request, raw response and injected values out of diagnostics.
export async function checkRejectedRequests(origin) {
  const endpoint = new URL('/api/mcp', localOrigin(origin))
  const rejected = {}
  let nextId = 0

  async function request(label, {
    method = 'POST', rpc = 'tools/call', name = lookup, args = { toolId }, protocol = version,
    headers = {}, extra = {}, meta, raw, chunked = false,
  } = {}) {
    const id = ++nextId
    const params = {
      _meta: {
        [PROTOCOL_VERSION_META_KEY]: protocol,
        [CLIENT_CAPABILITIES_META_KEY]: {},
        [CLIENT_INFO_META_KEY]: { name: 'webify-local-test', version: '1' },
        ...meta,
      },
      ...(rpc === 'tools/call' && { name, arguments: args }),
      ...extra,
    }
    const payload = raw ?? JSON.stringify({ jsonrpc: '2.0', id, method: rpc, params })
    const response = await fetch(endpoint, {
      method, redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'MCP-Protocol-Version': protocol,
        'Mcp-Method': rpc,
        ...(rpc === 'tools/call' && { 'Mcp-Name': name }),
        ...headers,
      },
      ...(method === 'POST' && { body: payload }),
      ...(chunked && { body: new Blob([payload]).stream(), duplex: 'half' }),
    })
    const text = await response.text()
    const wire = text + JSON.stringify(Object.fromEntries(response.headers))
    assert.ok(!wire.includes(marker) && !wire.includes(encoded), label + ' echoed injected data')
    assert.ok(!/\/Users\/|node_modules\/|file:\/\/|"stack"\s*:|<html/i.test(wire), label + ' leaked internals')
    assert.ok(!response.headers.has('mcp-session-id') && !response.headers.has('set-cookie'), label)
    assert.ok(response.headers.get('access-control-allow-origin') !== '*', label)
    assert.ok(/^application\/json\b/i.test(response.headers.get('content-type')), label + ' expected JSON')
    let data
    try { data = JSON.parse(text) }
    catch { assert.fail(label + ' returned invalid JSON') }
    return { status: response.status, id, data }
  }

  async function reject(label, options, expected, kind = 'http', message) {
    const { status, id, data } = await request(label, options)
    assert.equal(status, expected, label)
    if (kind === 'tool') {
      assert.ok(data.jsonrpc === '2.0' && data.id === id && data.result?.isError === true && !data.error, label)
      assert.ok(!data.result.structuredContent?.recipe && !data.result.structuredContent?.tools, label)
      assert.ok(data.result.content?.[0]?.text === message, label + ' expected ' + message)
    }
    else {
      assert.ok(data.error && !data.result, label)
      if (kind === 'rpc') assert.ok(data.jsonrpc === '2.0' && data.id === id && Number.isInteger(data.error.code), label)
    }
    rejected[label] = { status, kind, ...(message && { message }), ...(Number.isInteger(data.error?.code) && { code: data.error.code }) }
  }

  await reject('invalidOrigin', { headers: { Origin: 'https://webify.tools.example.invalid' } }, 403)
  await reject('opaqueOrigin', { headers: { Origin: 'null' } }, 403)
  for (const method of ['GET', 'DELETE', 'PUT']) await reject(method, { method }, 405)
  await reject('multipart', { headers: { 'Content-Type': 'multipart/form-data' }, raw: marker }, 415)
  await reject('invalidAccept', { headers: { Accept: '*/*' } }, 406)
  await reject('refusedStream', { headers: { Accept: 'application/json, text/event-stream;q=0' } }, 406)
  await reject('invalidJson', { raw: '{"' + marker + '":' }, 400)
  await reject('batch', { raw: '[]' }, 400)
  await reject('wrongEnvelope', { raw: JSON.stringify({ jsonrpc: '1.0', id: 1, method: 'tools/call' }) }, 400)
  const oversized = { raw: JSON.stringify({ padding: marker + 'x'.repeat(16_384) }) }
  await reject('oversized', oversized, 413)
  await reject('oversizedStream', { ...oversized, chunked: true }, 413)
  await reject('unsupportedProtocol', { protocol: '2026-12-01' }, 400)
  await reject('versionMismatch', { headers: { 'MCP-Protocol-Version': '2026-12-01' } }, 400)
  await reject('methodMismatch', { headers: { 'Mcp-Method': 'tools/list' } }, 400)
  await reject('nameMismatch', { headers: { 'Mcp-Name': list } }, 400)
  await reject('missingMeta', { rpc: 'tools/list', extra: { _meta: undefined } }, 400)
  await reject('extraMeta', { rpc: 'server/discover', meta: { localFile: marker } }, 400)
  await reject('reservedKey', { args: { toolId, ['__proto__']: marker } }, 400)
  await reject('extraField', { extra: { path: marker } }, 400)
  await reject('unknownMethod', { rpc: 'webify/unknown' }, 404)
  await reject('unknownMcpTool', { name: 'compress_image' }, 200, 'rpc')
  await reject('unknownTool', { args: { toolId: 'not-a-tool' } }, 200, 'tool', 'unknown_tool')
  await reject('unsupportedTool', { args: { toolId: 'resize-image' } }, 200, 'tool', 'unsupported_tool')
  await reject('invalidLocale', { args: { toolId, locale: 'fr' } }, 200, 'tool', 'invalid_locale')
  await reject('localeType', { args: { toolId, locale: 1 } }, 200, 'tool', 'invalid_locale')
  for (const [label, args] of Object.entries({
    missingTool: {}, extraQuality: { toolId, quality: 999 }, pathAsId: { toolId: '/tmp/' + marker },
    path: { toolId, file: '/tmp/' + marker }, base64: { toolId, data: 'data:image/png;base64,' + encoded },
    url: { toolId, url: 'https://example.invalid/' + marker }, output: { toolId, directory: marker },
    browser: { toolId, browserId: marker }, command: { toolId, command: marker },
    oversizedId: { toolId: 'a'.repeat(512) },
  })) await reject(label, { args }, 200, 'tool', 'invalid_arguments')
  await reject('listLocale', { name: list, args: { locale: 'fr' } }, 200, 'tool', 'invalid_locale')
  await reject('listExtra', { name: list, args: { toolId } }, 200, 'tool', 'invalid_arguments')
  assert.equal(rejected.unsupportedProtocol.code, -32022)
  for (const key of ['versionMismatch', 'methodMismatch', 'nameMismatch']) assert.equal(rejected[key].code, -32020)

  // Same endpoint, no initialize or cookie jar. Match each concurrent response to
  // its own request ID, expected locale and independently generated definition.
  await Promise.all(supportedLocales.map(async ({ code }) => {
    const headers = code === 'en' ? { Origin: 'https://webify.tools' } : {}
    const { status, data, id } = await request('concurrent-' + code, { args: { toolId, locale: code }, headers })
    assert.equal(status, 200)
    assert.ok(data.id === id && !data.error && !data.result?.isError)
    const expected = getExecutionRecipe(toolId, code)
    assert.ok(expected.ok)
    assert.deepEqual(data.result.structuredContent.recipe, expected.recipe)
    assert.equal(data.result.structuredContent.url, 'https://webify.tools' + expected.recipe.page.path + '?mode=agent')
  }))
  return { rejected, concurrent: supportedLocales.length, requests: nextId }
}
