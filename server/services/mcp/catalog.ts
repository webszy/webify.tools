import { getExecutionRecipe, type ExecutionRecipe } from '~~/app/agent/recipe'
import type { Locale } from '~~/app/config/locales'
import { tools } from '~~/app/data/tools'

// Only the card's two short fields are extracted from each app/i18n catalog.
// catalog.test.ts checks all locales against the originals without bundling the full catalogs here.
const summaries = {
  'compress-image': {
    'en': { name: 'Compress Image', description: 'Compress JPEG, WebP, and PNG images directly in your browser.' },
    'zh-cn': { name: '压缩图片', description: '在浏览器中压缩 JPEG、WebP 和 PNG 图片。' },
    'zh-tw': { name: '壓縮圖片', description: '在瀏覽器中直接壓縮 JPEG、WebP 與 PNG 圖片。' },
    'ja': { name: '画像を圧縮', description: 'JPEG、WebP、PNG をブラウザで圧縮できます。' },
    'es': { name: 'Comprimir imagen', description: 'Comprime imágenes JPEG, WebP y PNG directamente en tu navegador.' },
  },
} satisfies Record<ExecutionRecipe['toolId'], Record<Locale, { name: string, description: string }>>

type RecipeLookup =
  | { ok: true, value: { url: string, recipe: ExecutionRecipe } }
  | { ok: false, error: 'unknown_tool' | 'unsupported_tool' | 'recipe_not_available' | 'invalid_recipe' | 'unsupported_recipe_version' }

export function lookupRecipe(toolId: string, locale: Locale): RecipeLookup {
  if (!tools.some(tool => tool.id === toolId)) return { ok: false, error: 'unknown_tool' }
  if (!Object.hasOwn(summaries, toolId)) return { ok: false, error: 'unsupported_tool' }

  // Phase 4 already validates the complete recipe and returns an independent copy.
  const found = getExecutionRecipe(toolId, locale)
  if (!found.ok) {
    if (found.error === 'unsupported_recipe_version') return { ok: false, error: found.error }
    if (found.error === 'unsupported_tool') return { ok: false, error: 'recipe_not_available' }
    return { ok: false, error: 'invalid_recipe' }
  }
  const { recipe } = found
  if (recipe.toolId !== toolId || recipe.page.locale !== locale) return { ok: false, error: 'invalid_recipe' }
  const url = new URL('https://webify.tools')
  url.pathname = recipe.page.path
  url.searchParams.set('mode', recipe.page.mode)
  return { ok: true, value: { url: url.href, recipe } }
}

export function listTools(locale: Locale) {
  const available = tools.flatMap((tool) => {
    if (!Object.hasOwn(summaries, tool.id)) return []
    const lookup = lookupRecipe(tool.id, locale)
    if (!lookup.ok) return []
    const { url, recipe } = lookup.value
    return [{
      toolId: recipe.toolId,
      ...summaries[recipe.toolId][locale],
      category: tool.category,
      executionMode: recipe.executionMode,
      agentModeSupported: recipe.page.mode === 'agent',
      contractVersion: recipe.contractVersion,
      recipeVersion: recipe.recipeVersion,
      availability: 'ready' as const,
      url,
    }]
  })
  return { tools: available }
}
