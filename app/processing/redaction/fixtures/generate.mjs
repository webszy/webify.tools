import { readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { fixtureDocx, fixtureSpreadsheet } from './builders.ts'
import { encodeText } from '../file-adapters/encoding.ts'

const here = new URL('./', import.meta.url)
const source = await readFile(new URL('source.txt', here), 'utf8')
await writeFile(new URL('sample.txt', here), encodeText(source.replaceAll('\n', '\r\n'), { encoding: 'utf-8', bom: true }))
await writeFile(new URL('sample.md', here), `# Fictional test\n\n${source}\n\n\`\`\`html\n<script>globalThis.__redactorExecuted = true</script>\n\`\`\`\n`)
await writeFile(new URL('sample.log', here), encodeText(source.replaceAll('\n', '\r\n'), { encoding: 'utf-16le', bom: true }))
await writeFile(new URL('sample.json', here), '{\n "nested": [{"email":"fictional@example.com","password":"fictional-test-password"}], "n":900719925474099312345, "n":true\n}\n')
await writeFile(new URL('sample.csv', here), 'name,email,password\r\n"A, B",fictional@example.com,"fictional\r\nsecret"\r\n=1+1,safe,normal\r\n')
await writeFile(new URL('sample.docx', here), fixtureDocx())
for (const format of ['xlsx', 'xls']) await writeFile(new URL(`sample.${format}`, here), fixtureSpreadsheet(format))
if (process.platform === 'darwin') execFileSync('/usr/bin/textutil', ['-convert', 'doc', '-output', fileURLToPath(new URL('sample.doc', here)), fileURLToPath(new URL('source.txt', here))])
console.log('Generated fictional fixtures. Binary DOC uses macOS textutil; encrypted upstream fixtures are retained unchanged.')
