import { defineEventHandler, getRouterParam, setResponseHeaders } from 'h3'
import { sql } from 'drizzle-orm'
import { tools } from '../../../app/data/tools'
import { getDatabase } from '../../database/client'
import { toolStats } from '../../database/schema'

// GIF89a, 1 x 1, with a transparent palette entry. No filesystem or Node APIs.
const pixel = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), c => c.charCodeAt(0))

export default defineEventHandler(async (event) => {
  setResponseHeaders(event, {
    'content-type': 'image/gif',
    'cache-control': 'no-store, no-cache, must-revalidate',
    'pragma': 'no-cache',
    'expires': '0',
    'x-content-type-options': 'nosniff',
  })
  const tool = getRouterParam(event, 'tool', { decode: true })
  if (event.method === 'GET' && typeof tool === 'string' && tool.length <= 100
    && tools.some(entry => entry.id === tool && entry.status === 'ready')) {
    try {
      const db = getDatabase(event)
      const now = new Date()
      await db.insert(toolStats).values({ toolId: tool, openCount: 1, updatedAt: now })
        .onConflictDoUpdate({
          target: toolStats.toolId,
          set: { openCount: sql`${toolStats.openCount} + 1`, updatedAt: now },
        })
    }
    catch {
      // Counts are optional. Return the image even when D1 is unavailable.
      console.warn('[tool-open] count unavailable')
    }
  }
  return pixel
})
