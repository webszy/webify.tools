import { readFile } from 'node:fs/promises'
import { extractDocxText } from '../app/processing/file-text/docx.ts'

const bytes = new Uint8Array(await readFile(new URL('../app/processing/file-text/fixtures/rich.docx', import.meta.url)))
const text = await extractDocxText(bytes)
console.log(JSON.stringify(text, null, 0))
console.log('--- lines ---')
text.split('\n').forEach((line, index) => console.log(index, JSON.stringify(line)))
