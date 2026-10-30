import Papa from 'papaparse'
import type { TextSegment } from '../types'
import { isSensitiveField, REDACTION_LIMITS, RedactionError } from '../validation'
import { decodeText, encodeText } from './encoding'
import type { FileDocument } from './types'

function parse(text: string): string[][] {
  const result = Papa.parse<string[]>(text, { delimiter: ',', dynamicTyping: false, skipEmptyLines: false })
  if (result.errors.length || !Array.isArray(result.data)) throw new RedactionError('invalidCsv')
  if (result.data.reduce((total, row) => total + row.length, 0) > REDACTION_LIMITS.cells) throw new RedactionError('tooLarge')
  return result.data
}
const dangerousCell = /^[\t\r\n]|^[\s\uFEFF]*[=+\-@]/
const safeCell = (value: string) => dangerousCell.test(value) ? `'${value}` : value

export function parseCsv(bytes: Uint8Array): FileDocument {
  const source = decodeText(bytes), rows = parse(source.text)
  const newline = source.text.includes('\r\n') ? '\r\n' : source.text.includes('\r') ? '\r' : '\n'
  const segments: TextSegment[] = rows.flatMap((row, r) => row.map((text, c) => ({ id: `csv:${r}:${c}`, text, sensitiveField: r > 0 && isSensitiveField(rows[0]?.[c] ?? ''), location: { kind: 'csv' as const, row: r + 1, column: c + 1 } })))
  return {
    format: 'csv', outputFormat: 'csv', mime: 'text/csv', segments, warnings: ['csvFormulas'], confirmation: null,
    async write(updates) {
      const data = rows.map((row, r) => row.map((_text, c) => safeCell(updates.get(`csv:${r}:${c}`)!.text)))
      return encodeText(Papa.unparse(data, { delimiter: ',', newline, skipEmptyLines: false }), source)
    },
    async verify(output, updates) {
      const actual = parse(decodeText(output).text)
      if (actual.length !== rows.length || actual.some((row, r) => row.length !== rows[r]!.length || row.some((value, c) => value !== safeCell(updates.get(`csv:${r}:${c}`)!.text)))) throw new RedactionError('validationFailed')
    },
  }
}
