import cloudflare from '#webify-cloudflare'
import { serveWorkerMcp } from './services/mcp/http'

export default {
  ...cloudflare,
  fetch(request, env, context) {
    if (new URL(request.url).pathname === '/api/mcp') return serveWorkerMcp(request, env)
    return cloudflare.fetch(request, env, context)
  },
}
