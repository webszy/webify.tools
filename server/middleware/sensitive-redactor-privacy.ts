import { defineEventHandler, getRequestURL, setHeader } from 'h3'

export default defineEventHandler((event) => {
  let path: string
  try { path = decodeURIComponent(getRequestURL(event).pathname) }
  catch { return }
  if (!/^\/(?:[^/]+\/)?privacy-tools\/sensitive-(?:text|file)-redactor\/?$/i.test(path)) return
  // no-transform suppresses Cloudflare's automatic analytics-beacon injection.
  // Use middleware, not case-sensitive routeRules, for mixed-case route requests.
  setHeader(event, 'cache-control', 'private, no-store, no-transform')
  setHeader(event, 'referrer-policy', 'no-referrer')
  setHeader(event, 'x-content-type-options', 'nosniff')
})
