import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveAgentMode } from '~~/app/agent/mode'
import { getExecutionRecipe, validateExecutionRecipe } from '~~/app/agent/recipe'
import { agentRegistry } from '~~/app/agent/registry'
import { supportedLocales } from '~~/app/config/locales'
import publicTools from '~~/app/data/mcp-public-tools.generated.json' with { type: 'json' }
import { tools } from '~~/app/data/tools'
import { buildLocalePath } from '~~/app/utils/locale'
import { isPublicMcpTool } from '~~/app/utils/public-mcp-tools'
import summaries from './cards.generated.json' with { type: 'json' }
import { listTools, lookupRecipe } from './catalog'

async function translations(code: string) {
  const catalog = await import(`../../../app/i18n/${code}.ts`)
  return (catalog.messages ?? catalog.en).tools
}

// Verify the release boundary independently of the catalog's discoverable() filter.
const published = tools.filter(tool => agentRegistry.some(entry =>
  entry.toolId === tool.id && entry.status === 'production_verified'))

test('landing page and MCP Ready badges match production Discovery in every language', () => {
  assert.deepEqual(Object.keys(publicTools), supportedLocales.map(({ code }) => code))
  for (const { code } of supportedLocales) {
    const ids = listTools(code, false).tools.map(tool => tool.toolId)
    assert.deepEqual(ids, published.map(tool => tool.id))
    assert.deepEqual(publicTools[code], ids, 'Run pnpm generate:mcp-cards')
    assert.deepEqual(tools.filter(tool => isPublicMcpTool(code, tool.id)).map(tool => tool.id), ids)
    assert.equal(isPublicMcpTool(code, 'unknown-tool'), false)
    for (const id of publicTools[code]) {
      assert.equal(agentRegistry.find(entry => entry.toolId === id)?.status, 'production_verified')
      assert.equal(tools.find(tool => tool.id === id)?.status, 'ready')
    }
  }
})

test('generated cards contain only the two approved localized fields for every registered adapter', async () => {
  assert.deepEqual(Object.keys(summaries).sort(), agentRegistry.map(entry => entry.toolId).sort())
  for (const { toolId } of agentRegistry) {
    assert.deepEqual(Object.keys(summaries[toolId]), supportedLocales.map(item => item.code))
    for (const { code } of supportedLocales) {
      const { name, description } = (await translations(code))[toolId]
      assert.ok(name.trim() && description.trim())
      assert.deepEqual(summaries[toolId][code], { name, description }, 'Run pnpm generate:mcp-cards')
    }
  }
})

test('public discovery exposes only localized cards and their approved Agent Mode URLs', async () => {
  for (const { code } of supportedLocales) {
    const copy = await translations(code)
    const cards = published.map(({ id: toolId, category, localOnly, status, url }) => {
      assert.ok(localOnly && status === 'ready')
      const { name, description } = copy[toolId]
      const found = getExecutionRecipe(toolId, code)
      assert.ok(found.ok)
      const { recipeVersion, contractVersion, executionMode, schemaVersion } = found.recipe
      return {
        toolId, name, description, category, executionMode, agentModeSupported: true,
        ...(schemaVersion !== '1' && { schemaVersion }),
        contractVersion, recipeVersion, availability: 'ready',
        url: 'https://webify.tools' + buildLocalePath(code, url) + '?mode=agent',
      }
    })
    assert.deepEqual(listTools(code), { tools: cards })
  }
})

test('direct lookup returns the validated Phase 4 data without a discovery prerequisite', () => {
  for (const { code } of supportedLocales) {
    for (const { id } of published) {
      const result = lookupRecipe(id, code)
      assert.ok(result.ok)
      const { recipe, url } = result.value
      assert.equal(url, 'https://webify.tools' + recipe.page.path + '?mode=agent')
      assert.equal(resolveAgentMode(new URL(url)), 'agent')
      assert.equal(recipe.page.locale, code)
      const expected = getExecutionRecipe(id, code)
      assert.ok(expected.ok)
      assert.deepEqual(validateExecutionRecipe(recipe), expected)
      Reflect.set(recipe.page, 'path', '//example.invalid/')
      assert.deepEqual(lookupRecipe(id, code), { ok: true, value: { url, recipe: expected.recipe } })
    }
  }
})

test('unsupported registered tools and unknown IDs fail without echo or fallback', () => {
  for (const { id } of tools) {
    if (!published.some(tool => tool.id === id)) assert.deepEqual(lookupRecipe(id, 'en'), { ok: false, error: 'unsupported_tool' })
  }
  for (const id of ['missing', 'Compress Image', 'compress_image', '__proto__', 'constructor', 'compress-image?mode=agent']) {
    assert.deepEqual(lookupRecipe(id, 'en'), { ok: false, error: 'unknown_tool' })
  }
})

test('local discovery exposes only verified adaptations with all catalog translations', async () => {
  const ids: string[] = agentRegistry.filter(entry => ['locally_verified', 'production_verified'].includes(entry.status)).map(entry => entry.toolId)
  for (const { code } of supportedLocales) {
    const copyById = await translations(code)
    const cards = listTools(code, true).tools
    assert.deepEqual(cards.map(card => card.toolId).sort(), [...ids].sort())
    for (const card of cards) {
      const id = card.toolId
      const copy = copyById[id]
      const tool = tools.find(item => item.id === id)
      assert.ok(tool?.localOnly && tool.status === 'ready')
      assert.equal(card.category, tool.category)
      assert.equal(card.url, 'https://webify.tools' + buildLocalePath(code, tool.url) + '?mode=agent')
      assert.equal(card.name, copy.name)
      assert.equal(card.description, copy.description)
      const found = lookupRecipe(id, code, true)
      assert.ok(found.ok)
      assert.equal(found.value.url, card.url)
      const entry = agentRegistry.find(row => row.toolId === id)
      assert.ok(entry)
      assert.equal(found.value.recipe.schemaVersion, entry.schemaVersion)
      assert.equal('schemaVersion' in card ? card.schemaVersion : '1', entry.schemaVersion)
      assert.deepEqual(validateExecutionRecipe(found.value.recipe), getExecutionRecipe(id, code))
      assert.equal(resolveAgentMode(new URL(card.url)), 'agent')
    }
  }
  for (const { id } of tools) {
    if (!ids.includes(id)) assert.deepEqual(lookupRecipe(id, 'en', true), { ok: false, error: 'unsupported_tool' })
  }
})
