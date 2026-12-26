import { isJsonContentType, ProtocolErrorCode as Code } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { mcpGuide } from './guide'
import { createHandler, legacy, modern } from './server'

const id = z.union([z.int(), z.string().regex(/^[\w.:-]{1,96}$/)])
const version = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const label = z.string().min(1).max(128).regex(/^[\p{L}\p{N} _@.()+-]+$/u)
const clientInfo = z.strictObject({ name: label, version: label, title: label.optional() })
// Clients may advertise capabilities. None is requested or acted on here.
const capabilities = z.strictObject({
  roots: z.strictObject({ listChanged: z.boolean().optional() }).optional(),
  sampling: z.strictObject({ context: z.strictObject({}).optional(), tools: z.strictObject({}).optional() }).optional(),
  elicitation: z.strictObject({ form: z.strictObject({}).optional(), url: z.strictObject({}).optional() }).optional(),
  experimental: z.strictObject({}).optional(),
})
const meta = z.strictObject({
  'io.modelcontextprotocol/protocolVersion': version.optional(),
  'io.modelcontextprotocol/clientInfo': clientInfo.optional(),
  'io.modelcontextprotocol/clientCapabilities': capabilities.optional(),
  'progressToken': id.optional(),
})
// Codex CLI 0.177.3 adds correlation fields to tools/call, outside arguments.
// Validate the closed wire shape, then forward only protocol metadata to the SDK.
const opaqueId = z.string().regex(/^[\w.:-]{1,96}$/)
const callMeta = meta.extend({
  'threadId': z.uuid().optional(),
  'sessionId': z.uuid().optional(),
  'windowId': opaqueId.optional(),
  'callId': opaqueId.optional(),
  'itemId': opaqueId.optional(),
  'x-codex-turn-metadata': z.strictObject({
    session_id: z.uuid(), thread_id: z.uuid(), turn_id: z.uuid(),
    reasoning_effort: opaqueId, model: opaqueId, thread_source: opaqueId, turn_trigger: opaqueId,
    sandbox: opaqueId, sandbox_mode: opaqueId, auto_review_enabled: z.boolean(),
    node_repl_auto_review_required: z.boolean(), node_repl_disabled: z.boolean(),
    turn_started_at_unix_ms: z.int().nonnegative(), codex_version: opaqueId,
  }).optional(),
}).pipe(meta.strip())
const message = z.strictObject({
  jsonrpc: z.literal('2.0'), id: id.optional(), method: z.string().min(1).max(96), params: z.unknown().optional(),
})
const base = z.strictObject({ _meta: meta.optional() })
const initialize = base.extend({ protocolVersion: version, clientInfo, capabilities })
const call = base.extend({
  _meta: callMeta.optional(),
  name: z.string().regex(/^[\w.-]{1,64}$/),
  arguments: z.record(z.string(), z.unknown()).optional(),
})

function error(status: number, message: string, code: number = Code.InvalidRequest, requestId: string | number | null = null, data?: object) {
  return Response.json({ jsonrpc: '2.0', id: requestId, error: { code, message, data } },
    { status, headers: status === 405 ? { Allow: 'POST' } : {} })
}

function loopback(url: URL) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
}

function allowed(origin: string | null, url: URL) {
  return origin === null || origin === 'https://webify.tools'
    || (loopback(url) && origin === url.origin)
}

// The SDK's body reader has a byte cap but no cancellation hook. Read once
// here so a stalled upload releases its reader when the route deadline expires.
async function readBody(request: Request, maxBytes: number, signal: AbortSignal, discard = false) {
  // Returning on Content-Length alone can break the next request on a reused
  // workerd connection. Discard an oversized body up to the same byte/deadline
  // boundary as a chunked upload, without parsing or allocating for its length.
  const skip = discard || Number(request.headers.get('content-length')) > maxBytes
  if (!request.body) return skip ? null : ''
  const reader = request.body.getReader()
  const cancel = () => { void reader.cancel().catch(() => { /* connection already closed */ }) }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    const bytes = skip ? null : new Uint8Array(maxBytes)
    let offset = 0
    while (true) {
      const { value, done } = await reader.read()
      if (done) return bytes ? new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, offset)) : null
      if (offset + value.byteLength > maxBytes) {
        cancel()
        return null
      }
      bytes?.set(value, offset)
      offset += value.byteLength
    }
  }
  finally {
    signal.removeEventListener('abort', cancel)
    reader.releaseLock()
  }
}

interface RateLimit { limit: (options: { key: string }) => Promise<{ success: boolean }> }
interface WorkerEnv {
  NUXT_MCP_ENABLED?: unknown
  NUXT_MCP_MAX_BODY_BYTES?: unknown
  NUXT_MCP_TIMEOUT_MS?: unknown
  MCP_TRAFFIC?: RateLimit
  MCP_CLIENT?: RateLimit
}

function transportResponse(request: Request) {
  const { headers } = request
  const url = new URL(request.url)
  if (!allowed(headers.get('origin'), url)) return error(403, 'invalid_origin')
  if (request.method === 'GET' && !url.search) {
    const guide = mcpGuide(headers)
    if (guide) return guide
  }
  if (request.method !== 'POST') return error(405, 'method_not_allowed')
  if (url.search) return error(400, 'invalid_arguments', Code.InvalidParams)
  if (!isJsonContentType(headers.get('content-type')) || headers.has('content-encoding')) return error(415, 'unsupported_media_type')
  const accept = headers.get('accept')?.toLowerCase().split(',')
    .filter(item => !/;\s*q\s*=\s*0(?:\.0*)?\s*(?:;|$)/.test(item))
    .map(item => item.split(';')[0]!.trim())
  if (!accept?.includes('application/json') || !accept.includes('text/event-stream')) return error(406, 'not_acceptable')
}

async function dispatch(request: Request, maxBytes: number, signal: AbortSignal, worker?: WorkerEnv) {
  const { headers } = request
  if (worker) {
    // Cloudflare supplies CF-Connecting-IP. Never trust X-Forwarded-For.
    // A shared location budget bounds requests even with rotating addresses.
    try {
      if (!worker.MCP_TRAFFIC || !worker.MCP_CLIENT) return error(503, 'unavailable', Code.InternalError)
      if (!(await worker.MCP_TRAFFIC.limit({ key: 'webify-mcp' })).success
        || !(await worker.MCP_CLIENT.limit({ key: headers.get('cf-connecting-ip') || 'unknown' })).success) {
        return error(429, 'rate_limited')
      }
    }
    catch { return error(503, 'unavailable', Code.InternalError) }
    signal.throwIfAborted()
  }
  const response = transportResponse(request)
  if (response) {
    // An unread body can reset workerd's next keep-alive request. Once the
    // budgets allow it, discard bounded bytes without decoding rejected data.
    if (worker && request.body) {
      try { await readBody(request, maxBytes, signal, true) }
      catch { return response }
    }
    return response
  }

  let parsedBody: unknown
  try {
    const raw = await readBody(request, maxBytes, signal)
    if (raw === null) return error(413, 'request_too_large')
    // Schema libraries may otherwise silently discard this key before strict validation.
    parsedBody = JSON.parse(raw, (key, value) => {
      if (key === '__proto__') throw new SyntaxError('Reserved key')
      return value
    })
  }
  catch { return error(400, 'parse_error', Code.ParseError) }
  const parsed = message.safeParse(parsedBody)
  if (!parsed.success) return error(400, 'invalid_request')
  const { method, id, params } = parsed.data
  const notification = method === 'notifications/initialized'
  if (notification !== (id === undefined)) return error(400, 'invalid_request')
  if (!['server/discover', 'initialize', 'notifications/initialized', 'ping', 'tools/list', 'tools/call'].includes(method)) {
    return error(404, 'method_not_found', Code.MethodNotFound, id)
  }
  const schema = method === 'initialize' ? initialize : method === 'tools/call' ? call : base
  const checked = schema.safeParse(params === undefined ? {} : params)
  if (!checked.success) return error(400, 'invalid_arguments', Code.InvalidParams, id)
  const claimed = checked.data._meta?.['io.modelcontextprotocol/protocolVersion']
  const header = headers.get('mcp-protocol-version')
  // Limit the SDK's legacy fallback to one negotiated version. For modern
  // envelopes the SDK checks version, required metadata and mirrored headers.
  if (!claimed) {
    const handshake = method === 'initialize' && header === null
    if (!handshake && header !== legacy) return error(400, 'unsupported_protocol_version', Code.InvalidParams, id)
    if (method === 'server/discover') return error(400, 'invalid_arguments', Code.InvalidParams, id)
  }
  else if (claimed === legacy || notification || method === 'initialize') {
    return error(400, 'invalid_arguments', Code.InvalidParams, id)
  }

  signal.throwIfAborted()
  const handler = createHandler(maxBytes, loopback(new URL(request.url)))
  const close = () => { void handler.close() }
  signal.addEventListener('abort', close, { once: true })
  try {
    // One bounded read. The SDK owns protocol validation, negotiation and framing.
    const response = await handler.fetch(request, {
      parsedBody: method === 'tools/call' ? { ...parsed.data, params: checked.data } : parsedBody,
    })
    if (!response.ok) {
      const failure = await response.json() as { error?: { code?: number } }
      const code = failure.error?.code ?? Code.InternalError
      if (code === Code.UnsupportedProtocolVersion && claimed) {
        return error(response.status, 'unsupported_protocol_version', code, id, { supported: [modern], requested: claimed })
      }
      return error(response.status, code === -32020 ? 'header_mismatch' : 'protocol_error', code, id)
    }
    // Only finite replies (including legacy POST SSE) are enabled. Keep their headers and status.
    const body = response.body ? await response.arrayBuffer() : null
    const output = new Response(body, response)
    output.headers.delete('connection')
    return output
  }
  finally {
    signal.removeEventListener('abort', close)
    await handler.close()
  }
}

export interface McpConfig { enabled: unknown, maxBodyBytes: unknown, timeoutMs: unknown }

function limit(value: unknown, fallback: number) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? Math.min(n, fallback) : fallback
}

export async function serveWorkerMcp(request: Request, env: WorkerEnv) {
  const response = await serveMcp(request, {
    enabled: env.NUXT_MCP_ENABLED,
    maxBodyBytes: env.NUXT_MCP_MAX_BODY_BYTES,
    timeoutMs: env.NUXT_MCP_TIMEOUT_MS,
  }, env)
  response.headers.set('cache-control', 'private, no-store, no-transform')
  response.headers.set('x-robots-tag', 'noindex')
  return response
}

export async function serveMcp(request: Request, config: McpConfig, worker?: WorkerEnv) {
  if (config.enabled !== true && config.enabled !== 'true') return error(404, 'mcp_disabled')
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      dispatch(request, limit(config.maxBodyBytes, 16384), controller.signal, worker),
      new Promise<Response>((resolve) => {
        timer = setTimeout(() => {
          controller.abort()
          resolve(error(408, 'request_timeout'))
        }, limit(config.timeoutMs, 5000))
      }),
    ])
  }
  catch { return error(500, 'internal_error', Code.InternalError) }
  finally { clearTimeout(timer) }
}
