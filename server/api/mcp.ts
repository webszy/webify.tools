import { defineEventHandler, setHeader, toWebRequest } from 'h3'
import { serveMcp } from '../services/mcp/http'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  // Only the dev server uses H3. Never serve a production alias without the
  // rate limits and streaming deadline enforced by the Worker entry.
  setHeader(event, 'cache-control', 'private, no-store, no-transform')
  setHeader(event, 'x-robots-tag', 'noindex')
  return serveMcp(toWebRequest(event), {
    enabled: import.meta.dev && (process.env.NUXT_MCP_ENABLED ?? config.mcpEnabled),
    maxBodyBytes: config.mcpMaxBodyBytes,
    timeoutMs: config.mcpTimeoutMs,
  })
})
