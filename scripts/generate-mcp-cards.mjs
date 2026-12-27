import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { agentRegistry } from '../app/agent/registry.ts'
import { supportedLocales } from '../app/config/locales.ts'

// Keep the complete page translations out of the MCP Worker bundle.
const cards = Object.fromEntries(agentRegistry.map(({ toolId }) => [toolId, {}]))
for (const { code } of supportedLocales) {
  const catalog = await import(`../app/i18n/${code}.ts`)
  for (const [id, translations] of Object.entries(cards)) {
    const { name, description } = (catalog.messages ?? catalog.en).tools[id]
    assert.ok(name.trim() && description.trim(), `Missing MCP copy for ${code}/${id}`)
    translations[code] = { name, description }
  }
}

async function save(path, data) {
  const file = new URL(path, import.meta.url)
  const content = JSON.stringify(data, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    assert.equal(await readFile(file, 'utf8'), content, 'Run pnpm generate:mcp-cards')
  }
  else await writeFile(file, content)
}

await save('../server/services/mcp/cards.generated.json', cards)

// Discovery reads the generated cards. Load it only after the cards are up to date.
// Only public IDs reach the landing page. Names and routes come from the site catalog.
const { listTools } = await import('../server/services/mcp/catalog.ts')
await save('../app/data/mcp-public-tools.generated.json', Object.fromEntries(supportedLocales.map(({ code }) =>
  [code, listTools(code, false).tools.map(tool => tool.toolId)],
)))
