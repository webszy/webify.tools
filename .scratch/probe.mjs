import { readFile } from 'node:fs/promises'
import { extractLegacyDocText } from '../app/processing/file-text/doc.ts'
import { extractDocxText } from '../app/processing/file-text/docx.ts'
import { extractPdfText } from '../app/processing/file-text/pdf.ts'
import { analyzeText } from '../app/processing/text-stats/analyze.ts'

for (const name of process.argv.slice(2)) {
  const bytes = new Uint8Array(await readFile(name))
  const ext = name.split('.').pop()
  try {
    let text
    let pageCount
    if (ext === 'doc') text = await extractLegacyDocText(bytes)
    else if (ext === 'docx') text = await extractDocxText(bytes)
    else {
      const r = await extractPdfText(bytes)
      text = r.text
      pageCount = r.pageCount
    }
    console.log(`\n=== ${name} (${bytes.length} bytes) ===`)
    console.log('pageCount:', pageCount)
    console.log('stats:', JSON.stringify(analyzeText(text)))
    console.log('text.length:', text.length)
    console.log('text head:', JSON.stringify(text.slice(0, 200)))
  }
  catch (error) {
    console.log(`\n=== ${name} ===`)
    console.log('ERROR:', error?.constructor?.name, error?.message)
  }
}
