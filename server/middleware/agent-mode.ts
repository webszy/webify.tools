import { defineEventHandler, getRequestURL, setHeader } from 'h3'
import { resolveAgentMode } from '../../app/agent/mode'

export default defineEventHandler((event) => {
  if (resolveAgentMode(getRequestURL(event)) !== 'agent') return
  setHeader(event, 'cache-control', 'private, no-store, no-transform')
  setHeader(event, 'referrer-policy', 'no-referrer')
  setHeader(event, 'x-robots-tag', 'noindex, nofollow')
})
