import { createMcpHandler, ProtocolError, ProtocolErrorCode, Server, type Tool } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { defaultLocale, supportedLocales } from '~~/app/config/locales'
import { listTools, lookupRecipe } from './catalog'

export const modern = '2026-07-28'
export const legacy = '2025-11-25'
const identity = {
  name: 'webify', title: 'Webify MCP', version: '0.1.0',
  description: "Webify provides discovery and structured execution recipes for local browser tools. Files are processed by the user's authorized browser, not by the Webify MCP server.",
}
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
const locale = z.enum(supportedLocales.map(item => item.code)).default(defaultLocale)
const listArgs = z.strictObject({ locale })
const recipeArgs = z.strictObject({ toolId: z.string().max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), locale })

function input(schema: typeof listArgs | typeof recipeArgs) {
  // Only JSON fields cross the wire (drop Zod's non-enumerable Standard Schema helpers).
  return JSON.parse(JSON.stringify(z.toJSONSchema(schema, { io: 'input' }))) as Tool['inputSchema']
}

// Project the wire shape from the approved catalog. Never inline the executable
// sequence in tools/list. The much stricter Phase 4 validator gates every lookup.
function shape(sample: object) {
  const properties = Object.fromEntries(Object.entries(sample).map(([key, value]) => {
    if (Array.isArray(value)) return [key, { type: 'array', minItems: value.length, maxItems: value.length }]
    return [key, { type: typeof value, ...((key.endsWith('Version') || key === 'toolId') && { const: value }) }]
  }))
  return { type: 'object' as const, properties, required: Object.keys(sample), additionalProperties: false }
}

function definitions(local: boolean): Tool[] {
  const cards = listTools(defaultLocale, local).tools
  const recipes = cards.map((card) => {
    const found = lookupRecipe(card.toolId, defaultLocale, local)
    if (!found.ok) throw new ProtocolError(ProtocolErrorCode.InternalError, 'recipe_not_available')
    return shape(found.value.recipe)
  })
  if (!cards.length) throw new ProtocolError(ProtocolErrorCode.InternalError, 'recipe_not_available')
  // Keep v1's single-schema wire format when only the published tool is visible.
  function alternatives(options: ReturnType<typeof shape>[]) {
    return options.length === 1 ? options[0]! : { type: 'object' as const, oneOf: options }
  }
  return [{
    name: 'webify_list_tools',
    description: 'List Webify tools that have supported browser execution recipes. This is a read-only discovery operation.',
    inputSchema: input(listArgs),
    outputSchema: {
      type: 'object', properties: { tools: { type: 'array', maxItems: cards.length, items: alternatives(cards.map(shape)) } },
      required: ['tools'], additionalProperties: false,
    },
    annotations,
  }, {
    name: 'webify_get_execution_recipe',
    description: 'Get a validated execution recipe for a supported Webify tool. The recipe guides an authorized local browser to operate the tool. This method does not execute the tool or access local files.',
    inputSchema: input(recipeArgs),
    outputSchema: {
      type: 'object', properties: { url: { type: 'string' }, recipe: alternatives(recipes) },
      required: ['url', 'recipe'], additionalProperties: false,
    },
    annotations,
  }]
}

function failed(text: string) {
  return { isError: true as const, content: [{ type: 'text' as const, text }] }
}

export function createHandler(maxRequestBodySize: number, local = false) {
  return createMcpHandler(({ era }) => {
    const server = new Server(identity, {
      supportedProtocolVersions: [modern, legacy], capabilities: { tools: {} },
    })
    server.setRequestHandler('tools/list', () => ({ tools: definitions(local) }))
    server.setRequestHandler('tools/call', ({ params }) => {
      function result(data: Record<string, unknown>) {
        return {
          structuredContent: data,
          content: era === 'legacy' ? [{ type: 'text' as const, text: JSON.stringify(data) }] : [],
        }
      }
      const args = params.arguments ?? {}
      if (params.name === 'webify_list_tools') {
        const parsed = listArgs.safeParse(args)
        if (parsed.success) return result(listTools(parsed.data.locale, local))
      }
      else if (params.name === 'webify_get_execution_recipe') {
        const parsed = recipeArgs.safeParse(args)
        if (parsed.success) {
          const found = lookupRecipe(parsed.data.toolId, parsed.data.locale, local)
          return found.ok ? result(found.value) : failed(found.error)
        }
      }
      else {
        throw new ProtocolError(ProtocolErrorCode.InvalidParams, 'unknown_tool')
      }
      return failed(locale.safeParse(args.locale).success ? 'invalid_arguments' : 'invalid_locale')
    })
    return server
  }, { legacy: 'stateless', keepAliveMs: 0, maxRequestBodySize, logger: {} })
}
