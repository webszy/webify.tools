import { readFile } from 'node:fs/promises'
import { markdownToPlainText } from '../app/processing/file-text/markdown.ts'

const read = name => readFile(new URL(`../app/processing/file-text/fixtures/${name}`, import.meta.url), 'utf8')
console.log('--- sample.md ---')
console.log(JSON.stringify(await read('sample.md')))
console.log('--- markdownToPlainText ---')
console.log(await markdownToPlainText(await read('sample.md')))
console.log('--- END ---')
