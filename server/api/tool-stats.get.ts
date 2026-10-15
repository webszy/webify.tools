import { defineEventHandler, setResponseHeader, setResponseStatus } from 'h3'
import { inArray } from 'drizzle-orm'
import { tools } from '../../app/data/tools'
import { getDatabase } from '../database/client'
import { toolStats } from '../database/schema'

export default defineEventHandler(async (event): Promise<Record<string, number>> => {
  try {
    const ids = tools.filter(tool => tool.status === 'ready').map(tool => tool.id)
    const rows = await getDatabase(event)
      .select({ id: toolStats.toolId, count: toolStats.openCount })
      .from(toolStats).where(inArray(toolStats.toolId, ids))
    setResponseHeader(event, 'cache-control', 'public, max-age=30, s-maxage=60')
    return Object.fromEntries(rows.map(row => [row.id, row.count]))
  }
  catch {
    // A failed read is not a genuine zero. Cards retain their placeholder.
    setResponseHeader(event, 'cache-control', 'no-store')
    setResponseStatus(event, 503)
    return {}
  }
})
