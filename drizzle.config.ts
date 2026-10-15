import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: './server/database/schema/tool-stats.ts',
  out: './drizzle',
  dialect: 'sqlite',
})

