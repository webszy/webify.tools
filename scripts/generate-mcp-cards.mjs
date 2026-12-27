import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { supportedLocales } from '../app/config/locales.ts'
import { listTools } from '../server/services/mcp/catalog.ts'

async function save(path, data) {
  const file = new URL(path, import.meta.url)
  const content = JSON.stringify(data, null, 2) + '\n'
  if (process.argv.includes('--check')) {
    assert.equal(await readFile(file, 'utf8'), content, 'Run pnpm generate:mcp-cards')
  }
  else await writeFile(file, content)
}

await save('../app/data/mcp-public-tools.generated.json', Object.fromEntries(supportedLocales.map(({ code }) =>
  [code, listTools(code).tools.map(tool => tool.toolId)],
)))
