import type { Locale } from '~/config/locales'
import publicToolIds from '~/data/mcp-public-tools.generated.json' with { type: 'json' }

// Generated from production Discovery. Never infer MCP support from site availability.
export function isPublicMcpTool(locale: Locale, id: string) {
  const ids: readonly string[] = publicToolIds[locale]
  return ids.includes(id)
}
