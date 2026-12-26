import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { evidenceDirectory } from './lib/local-e2e.mjs'
import { createHash } from 'node:crypto'
import * as XLSX from 'xlsx'
import * as CFB from 'cfb/cfb.js'
import { prepareFile, scanDocument, exportDocument } from '../app/processing/redaction/file-adapters/index.ts'
import { defaultRedactionOptions } from '../app/processing/redaction/types.ts'
import { readOfficeZip } from '../app/processing/redaction/file-adapters/archive.ts'

const evidence = evidenceDirectory('redactor-format', process.argv[2])
const directory = `${evidence}/format-outputs`
mkdirSync(directory, { recursive: true })
const report = { formats: [] }, options = defaultRedactionOptions()
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
for (const format of ['txt', 'md', 'log', 'json', 'csv', 'doc', 'docx', 'xls', 'xlsx']) {
  const bytes = new Uint8Array(readFileSync(`app/processing/redaction/fixtures/sample.${format}`))
  const document = await prepareFile(new File([bytes], `sample.${format}`)), scan = scanDocument(document, options)
  const variants = []
  for (const keep of [false, true]) {
    const decisions = keep ? { [scan.matches[0].id]: 'keep' } : {}
    const result = await exportDocument(document, scan.matches, decisions, options, true)
    const name = `${format}-${keep ? 'keep-one' : 'redact-all'}.redacted.${result.outputFormat}`
    writeFileSync(`${directory}/${name}`, result.bytes)
    const reopened = await prepareFile(new File([result.bytes], name)), rescan = scanDocument(reopened, options)
    assert.equal(rescan.matches.length, keep ? 1 : 0, format)
    let structure
    if (result.outputFormat === 'docx') {
      const parts = readOfficeZip(result.bytes)
      structure = [...parts.keys()]
      assert.equal(parts.size, 3)
      const all = [...parts.values()].map(value => new TextDecoder().decode(value)).join('')
      assert.ok(!all.includes('fictional-hidden-secret'))
      if (!keep) for (const secret of ['fictional@example.com', '13800138000', '4111 1111 1111 1111', 'fictional-test-password']) assert.ok(!all.includes(secret))
      const mammoth = await import('mammoth/mammoth.browser.js')
      const text = await mammoth.default.extractRawText({ arrayBuffer: result.bytes.slice().buffer })
      assert.ok(text.value.includes('[REDACTED]'))
    }
    else if (['xls', 'xlsx'].includes(result.outputFormat)) {
      const book = XLSX.read(result.bytes, { type: 'array', cellFormula: true })
      structure = format === 'xls' ? CFB.read(result.bytes, { type: 'array' }).FullPaths : [...readOfficeZip(result.bytes).keys()]
      assert.ok(!book.vbaraw && !book.Workbook?.Names?.length)
      assert.equal(book.Workbook.Sheets[1].Hidden, 1)
      for (const sheet of Object.values(book.Sheets)) for (const [address, cell] of Object.entries(sheet)) if (!address.startsWith('!')) assert.ok(!cell.f && !cell.l && !cell.c)
      if (format === 'xls') assert.deepEqual([...result.bytes.slice(0, 8)], [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
    }
    variants.push({ keepOne: keep, output: name, bytes: result.bytes.length, sha256: hash(result.bytes), reopened: true, rescanMatches: rescan.matches.length, structure })
  }
  report.formats.push({ format, status: ['doc', 'docx', 'xls', 'xlsx'].includes(format) ? 'Partial' : 'Ready', inputBytes: bytes.length, inputSha256: hash(bytes), detectedMatches: scan.matches.length, outputFormat: document.outputFormat, warnings: document.warnings, requiresConfirmation: document.confirmation, variants })
  console.log(`PASS ${format}: genuine input, redact-all/Keep output, reopen, rescan and carrier checks`)
}
writeFileSync(`${evidence}/format-audit.json`, JSON.stringify(report, null, 2) + '\n')
