import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveAgentMode } from '~~/app/agent/mode'
import { getExecutionRecipe, validateExecutionRecipe } from '~~/app/agent/recipe'
import { supportedLocales } from '~~/app/config/locales'
import publicTools from '~~/app/data/mcp-public-tools.generated.json' with { type: 'json' }
import { tools } from '~~/app/data/tools'
import { en } from '~~/app/i18n/en'
import { messages as es } from '~~/app/i18n/es'
import { messages as ja } from '~~/app/i18n/ja'
import { messages as zhCn } from '~~/app/i18n/zh-cn'
import { messages as zhTw } from '~~/app/i18n/zh-tw'
import { buildLocalePath } from '~~/app/utils/locale'
import { isPublicMcpTool } from '~~/app/utils/public-mcp-tools'
import { listTools, lookupRecipe } from './catalog'

const catalogs = { en, es, ja, 'zh-cn': zhCn, 'zh-tw': zhTw }
const toolId = 'compress-image'

test('landing page and MCP Ready badges match production Discovery in every language', () => {
  assert.deepEqual(Object.keys(publicTools), supportedLocales.map(({ code }) => code))
  for (const { code } of supportedLocales) {
    const published = listTools(code).tools.map(tool => tool.toolId)
    assert.deepEqual(publicTools[code], published, 'Run pnpm generate:mcp-cards')
    assert.deepEqual(tools.filter(tool => isPublicMcpTool(code, tool.id)).map(tool => tool.id), published)
    assert.equal(isPublicMcpTool(code, 'unknown-tool'), false)
    for (const id of publicTools[code]) {
      assert.equal(tools.find(tool => tool.id === id)?.status, 'ready')
    }
  }
})

test('discovery exposes only the localized card and its approved Agent Mode URL', () => {
  const tool = tools.find(item => item.id === toolId)
  assert.ok(tool && tool.localOnly && tool.status === 'ready')
  for (const { code } of supportedLocales) {
    const { name, description } = catalogs[code].tools[toolId]
    const found = getExecutionRecipe(toolId, code)
    assert.ok(found.ok)
    const { recipeVersion, contractVersion, executionMode } = found.recipe
    const url: string = 'https://webify.tools' + buildLocalePath(code, tool.url) + '?mode=agent'
    assert.deepEqual(listTools(code), { tools: [{
      toolId, name, description, category: tool.category, executionMode, agentModeSupported: true,
      contractVersion, recipeVersion, availability: 'ready', url,
    }] })
  }
})

test('direct lookup returns the validated Phase 4 data without a discovery prerequisite', () => {
  for (const { code } of supportedLocales) {
    const result = lookupRecipe(toolId, code)
    assert.ok(result.ok)
    const { recipe, url } = result.value
    assert.equal(url, 'https://webify.tools' + recipe.page.path + '?mode=agent')
    assert.equal(resolveAgentMode(new URL(url)), 'agent')
    assert.equal(recipe.page.locale, code)
    const expected = getExecutionRecipe(toolId, code)
    assert.ok(expected.ok)
    assert.deepEqual(validateExecutionRecipe(recipe), expected)
    Reflect.set(recipe.page, 'path', '//example.invalid/')
    assert.deepEqual(lookupRecipe(toolId, code), { ok: true, value: { url, recipe: expected.recipe } })
  }
})

test('unsupported registered tools and unknown IDs fail without echo or fallback', () => {
  for (const { id } of tools) {
    if (id !== toolId) assert.deepEqual(lookupRecipe(id, 'en'), { ok: false, error: 'unsupported_tool' })
  }
  for (const id of ['missing', 'Compress Image', 'compress_image', '__proto__', 'constructor', 'compress-image?mode=agent']) {
    assert.deepEqual(lookupRecipe(id, 'en'), { ok: false, error: 'unknown_tool' })
  }
})
