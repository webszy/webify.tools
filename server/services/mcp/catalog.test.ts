import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveAgentMode } from '~~/app/agent/mode'
import { getExecutionRecipe, validateExecutionRecipe } from '~~/app/agent/recipe'
import { supportedLocales } from '~~/app/config/locales'
import { tools } from '~~/app/data/tools'
import { en } from '~~/app/i18n/en'
import { messages as es } from '~~/app/i18n/es'
import { messages as ja } from '~~/app/i18n/ja'
import { messages as zhCn } from '~~/app/i18n/zh-cn'
import { messages as zhTw } from '~~/app/i18n/zh-tw'
import { buildLocalePath } from '~~/app/utils/locale'
import { listTools, lookupRecipe } from './catalog'

const catalogs = { en, es, ja, 'zh-cn': zhCn, 'zh-tw': zhTw }
const toolId = 'compress-image'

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

test('local discovery exposes only verified adaptations with all five catalog translations', () => {
  const ids = ['compress-image', 'resize-image', 'convert-image', 'merge-pdf', 'exif-viewer', 'video-trimmer']
  for (const { code } of supportedLocales) {
    const cards = listTools(code, true).tools
    assert.deepEqual(cards.map(card => card.toolId).sort(), [...ids].sort())
    for (const card of cards) {
      const id = card.toolId
      const copy = catalogs[code].tools[id]
      assert.equal(card.name, copy.name)
      assert.equal(card.description, copy.description)
      const found = lookupRecipe(id, code, true)
      assert.ok(found.ok)
      assert.equal(found.value.url, card.url)
      assert.equal(found.value.recipe.schemaVersion, id === toolId ? '1' : '2')
      assert.deepEqual(validateExecutionRecipe(found.value.recipe), getExecutionRecipe(id, code))
      assert.equal(resolveAgentMode(new URL(card.url)), 'agent')
    }
  }
  for (const { id } of tools) {
    if (!ids.includes(id)) assert.deepEqual(lookupRecipe(id, 'en', true), { ok: false, error: 'unsupported_tool' })
  }
})
