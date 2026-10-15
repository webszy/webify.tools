import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const toolStats = sqliteTable('tool_stats', {
  toolId: text('tool_id').primaryKey(),
  openCount: integer('open_count').notNull().default(0),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
})
