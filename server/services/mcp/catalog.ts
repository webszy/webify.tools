import { agentPageUrl, getExecutionRecipe, type ExecutionRecipe } from '~~/app/agent/recipe'
import { discoverable, registeredTools, registration } from '~~/app/agent/registry'
import type { Locale } from '~~/app/config/locales'
import { tools } from '~~/app/data/tools'
import summaries from './cards.generated.json' with { type: 'json' }

type RecipeLookup =
  | { ok: true, value: { url: string, recipe: ExecutionRecipe } }
  | { ok: false, error: 'unknown_tool' | 'unsupported_tool' | 'recipe_not_available' | 'invalid_recipe' | 'unsupported_recipe_version' }

export function lookupRecipe(toolId: string, locale: Locale, local = false): RecipeLookup {
  if (!tools.some(tool => tool.id === toolId)) return { ok: false, error: 'unknown_tool' }
  const entry = registration(toolId)
  if (!entry || !discoverable(entry.status, local) || !summaries[entry.toolId]?.[locale]) return { ok: false, error: 'unsupported_tool' }

  // Phase 4 already validates the complete recipe and returns an independent copy.
  const found = getExecutionRecipe(toolId, locale)
  if (!found.ok) {
    if (found.error === 'unsupported_recipe_version') return { ok: false, error: found.error }
    if (found.error === 'unsupported_tool') return { ok: false, error: 'recipe_not_available' }
    return { ok: false, error: 'invalid_recipe' }
  }
  const { recipe } = found
  if (recipe.toolId !== toolId || recipe.page.locale !== locale) return { ok: false, error: 'invalid_recipe' }
  const url = agentPageUrl(recipe.page.path)
  if (!url) return { ok: false, error: 'invalid_recipe' }
  return { ok: true, value: { url, recipe } }
}

export function listTools(locale: Locale, local = false) {
  const available = registeredTools.flatMap(({ tool }) => {
    const lookup = lookupRecipe(tool.id, locale, local)
    if (!lookup.ok) return []
    const { url, recipe } = lookup.value
    return [{
      toolId: recipe.toolId,
      ...summaries[recipe.toolId][locale],
      category: tool.category,
      executionMode: recipe.executionMode,
      agentModeSupported: recipe.page.mode === 'agent',
      ...(recipe.schemaVersion !== '1' && { schemaVersion: recipe.schemaVersion }),
      contractVersion: recipe.contractVersion,
      recipeVersion: recipe.recipeVersion,
      availability: 'ready' as const,
      url,
    }]
  })
  return { tools: available }
}
