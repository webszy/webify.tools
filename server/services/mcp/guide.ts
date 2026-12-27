import { defaultLocale, isSupportedLocale, type Locale } from '~~/app/config/locales'
import { codexSetup, mcpGuideCopy as mcpCopy } from '~~/app/i18n/mcp'

function guideLocale(languages: string | null): Locale {
  let chosen: Locale = defaultLocale
  let best = 0
  for (const item of languages?.toLowerCase().split(',', 16) ?? []) {
    const [range, weight] = item.split(/;\s*q\s*=/, 2)
    const tag = range?.trim()
    const quality = Number(weight ?? 1)
    if (!tag || !Number.isFinite(quality) || quality <= best || quality > 1) continue
    const primary = tag.split('-')[0]
    const locale = primary === 'zh'
      ? (/^zh-(hant|tw|hk|mo)\b/.test(tag) ? 'zh-tw' : 'zh-cn')
      : primary
    if (!isSupportedLocale(locale)) continue
    chosen = locale
    best = quality
  }
  return chosen
}

// A GET from an MCP client probes for a standalone SSE stream. Never answer
// that probe with a successful document, even if it also accepts */*.
export function mcpGuide(headers: Headers) {
  if (headers.has('last-event-id') || [...headers.keys()].some(key => key.toLowerCase().startsWith('mcp-'))) return
  let acceptsGuide = false
  for (const item of (headers.get('accept') ?? '*/*').toLowerCase().split(',')) {
    const type = item.split(';', 1)[0]!.trim()
    if (type === 'text/event-stream' || type === 'application/json') return
    const excluded = /;\s*q\s*=\s*0(?:\.0*)?\s*(?:;|$)/.test(item)
    if (type === 'text/plain' && excluded) return
    if (!excluded && ['text/plain', 'text/html', 'text/*', '*/*'].includes(type)) acceptsGuide = true
  }
  if (!acceptsGuide) return

  const locale = guideLocale(headers.get('accept-language'))
  const { interfaces, workflow, example } = mcpCopy[locale]
  const text = [
    'Webify MCP · Experimental Preview',
    interfaces.agentBody,
    'webify_list_tools → webify_get_execution_recipe',
    '',
    workflow.plan,
    ...codexSetup,
    '',
    workflow.setup,
    '',
    `${example.title} · Compress Image (compress-image)`,
    example.prompt,
    '',
    `https://webify.tools/${locale}/mcp`,
    '',
  ].join('\n')
  return new Response(text, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Language': locale,
      'Vary': 'Accept, Accept-Language',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
