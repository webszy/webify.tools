import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createInventory, loadSources, outputNames, renderDocuments, validateDocuments, validateInventory } from './lib/llms.mjs'

const args = process.argv.slice(2)
assert.ok(args.length === 0 || (args.length === 1 && args[0] === '--check'), 'Usage: pnpm generate:llms [--check]')
const sources = await loadSources()
const inventory = createInventory(sources)
await validateInventory(inventory, sources)
const documents = renderDocuments(sources, inventory)
validateDocuments(documents, inventory)
assert.deepEqual(renderDocuments(sources), documents, 'Generation must be deterministic')

for (const name of outputNames) {
  const file = new URL(`../public/${name}`, import.meta.url)
  if (args.includes('--check')) {
    assert.equal(await readFile(file, 'utf8'), documents[name], `${name} is stale; run pnpm generate:llms`)
  }
  else {
    await writeFile(file, documents[name], 'utf8')
    assert.equal(await readFile(file, 'utf8'), documents[name], `${name}: write verification failed`)
  }
}
console.log(`${args.includes('--check') ? 'Verified' : 'Generated'} ${outputNames.join(' and ')}: ${inventory.length} unique public URLs`)
for (const locale of sources.locales) console.log(`  ${locale.code}: ${inventory.filter(page => page.locale === locale.code).length} pages`)
for (const { slug } of sources.categories.filter(category => category.slug !== 'popular-tools')) console.log(`  ${slug}: ${sources.registeredTools.filter(tool => tool.category === slug && tool.status === 'ready' && tool.indexable).length} available tools`)
