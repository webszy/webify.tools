import type { WordBlock, WordCell } from '../file-text/word-blocks'
import { containingMerge } from './cells'
import { excelMatches } from './match-excel'
import {
  ExtractorError, limits,
  type Candidate, type DocumentInfo, type DocumentModel, type FieldConfig, type FieldResult, type LocatedText, type SourceLocation,
} from './types'

interface TextIndex {
  sequences: LocatedText[][]
  neighbors: Array<{ label: string, values: LocatedText[] }>
}

function cellIndexInColumn(row: WordCell[] | undefined, column: number): number {
  if (!row) return -1
  let start = 0
  let end = row.length
  while (start < end) {
    const middle = Math.floor((start + end) / 2)
    const cell = row[middle]!
    if (cell.column > column) end = middle
    else if (cell.column + cell.span <= column) start = middle + 1
    else return middle
  }
  return -1
}

function wordIndex(blocks: WordBlock[]): TextIndex {
  const sequences: LocatedText[][] = []
  const neighbors: TextIndex['neighbors'] = []
  let paragraph = 0
  let table = 0
  function walk(items: WordBlock[], parent?: Extract<SourceLocation, { kind: 'wordCell' }>) {
    let sequence: LocatedText[] = []
    for (const block of items) {
      if (block.kind === 'paragraph') {
        paragraph++
        block.text.split('\n').forEach((value, index) => {
          sequence.push({ value, source: parent ?? { kind: 'paragraph', paragraph, line: index + 1 } })
        })
        continue
      }
      if (sequence.length) sequences.push(sequence)
      sequence = []
      const tableNumber = ++table
      const rows = block.rows.map((row, rowIndex) => row.map((cell) => {
        const source = { kind: 'wordCell' as const, table: tableNumber, row: rowIndex + 1, column: cell.column }
        const value = cell.blocks.flatMap(item => item.kind === 'paragraph' ? [item.text] : []).join('\n').trim()
        return { cell, source, value }
      }))
      rows.forEach((row, rowIndex) => row.forEach((item, index) => {
        walk(item.cell.blocks, item.source)
        if (!item.value) return
        const right = row[index + 1]
        const belowIndex = cellIndexInColumn(block.rows[rowIndex + 1], item.cell.column)
        const below = rows[rowIndex + 1]?.[belowIndex]
        const values: LocatedText[] = []
        if (right?.value && right.cell.column === item.cell.column + item.cell.span) values.push(right)
        if (below?.value) values.push(below)
        if (values.length) neighbors.push({ label: item.value, values })
      }))
    }
    if (sequence.length) sequences.push(sequence)
  }
  walk(blocks)
  return { sequences, neighbors }
}

function textIndex(document: Exclude<DocumentModel, { sheets: unknown }>): TextIndex {
  if ('blocks' in document) return wordIndex(document.blocks)
  if ('pages' in document) {
    return { neighbors: [], sequences: document.pages.map(page => page.blocks.map((value, index) => ({
      value, source: { kind: 'pdf', page: page.number, block: index + 1 },
    }))) }
  }
  return { neighbors: [], sequences: [document.lines.map((value, index) => ({ value, source: { kind: 'line', line: index + 1 } }))] }
}

export function documentInfo(document: DocumentModel): DocumentInfo {
  const preview: LocatedText[] = []
  if ('sheets' in document) {
    for (const sheet of document.sheets) {
      for (const cell of sheet.cells.values()) {
        if (preview.length >= limits.preview) break
        if (cell.value === null) continue
        const merge = containingMerge(sheet, cell)
        if (merge && (merge.start.row !== cell.row || merge.start.column !== cell.column)) continue
        preview.push({ value: cell.value.slice(0, 240), source: { kind: 'excel', sheet: sheet.name, address: cell.address, row: cell.row, column: cell.column } })
      }
    }
  }
  else {
    for (const sequence of textIndex(document).sequences) {
      for (const item of sequence) {
        if (preview.length >= limits.preview) break
        if (item.value.trim()) preview.push({ value: item.value.trim().slice(0, 240), source: item.source })
      }
      if (preview.length >= limits.preview) break
    }
  }
  return {
    format: document.format,
    pageCount: 'pages' in document ? document.pages.length : 0,
    sheetNames: 'sheets' in document ? document.sheets.map(sheet => sheet.name) : [],
    preview,
  }
}

function labelKey(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ').replace(/:$/, '').trimEnd()
}

function* textMatches(index: TextIndex, config: FieldConfig, matches: (value: string) => boolean): Generator<Candidate> {
  const scope = config.scope
  for (const sequence of index.sequences) {
    if (scope.kind === 'page' && (sequence[0]?.source.kind !== 'pdf' || sequence[0].source.page !== scope.page)) continue
    for (const [position, item] of sequence.entries()) {
      const divider = item.value.search(/[:：]/)
      if (divider >= 0 && matches(item.value.slice(0, divider))) {
        const value = item.value.slice(divider + 1).trim()
        if (value) {
          yield { value, source: item.source }
          continue
        }
      }
      if (!matches(item.value)) continue
      const next = sequence[position + 1]
      if (next?.value.trim()) yield { value: next.value.trim(), source: next.source }
    }
  }
  for (const neighbor of index.neighbors) {
    if (!matches(neighbor.label)) continue
    yield* neighbor.values
  }
}

function decided(result: FieldResult, selected: Candidate): FieldResult {
  return { ...result, status: selected.issue ? 'error' : 'matched', value: selected.value, source: selected.source, issue: selected.issue }
}

export function resolveField(result: FieldResult, choice: number | undefined): FieldResult {
  const selected = choice !== undefined && result.status === 'ambiguous' ? result.candidates[choice] : undefined
  return selected ? decided(result, selected) : result
}

export function fieldJson(results: FieldResult[]): string | null {
  if (!results.length || results.some(result => result.status === 'ambiguous')) return null
  return `${JSON.stringify(Object.fromEntries(results.map(result => [result.key, result.value])), null, 2)}\n`
}

export function validFields(fields: FieldConfig[]): boolean {
  if (!fields.length || fields.length > limits.fields) return false
  const keys = fields.map(field => field.key.trim())
  return new Set(keys).size === fields.length && fields.every((field, index) => keys[index]!.length > 0
    && field.key.length <= limits.fieldCharacters && field.label.length <= limits.fieldCharacters
    && (field.mode === 'reference' || Boolean(labelKey(field.label)))
    && field.aliases.join(',').length <= limits.aliasesCharacters
    && (field.reference?.length ?? 0) <= limits.fieldCharacters)
}

export function matchFields(document: DocumentModel, fields: FieldConfig[]): FieldResult[] {
  if (!validFields(fields)) throw new ExtractorError('invalidFields')
  const fieldLabels = fields.map(field => [...new Set([field.label, ...field.aliases].map(labelKey).filter(Boolean))])
  const index = 'sheets' in document ? null : textIndex(document)
  let characters = 0
  return fields.map((config, position) => {
    const key = config.key.trim()
    const result: FieldResult = { key, label: config.label.trim() || key, status: 'missing', value: null, source: null, candidates: [] }
    const matches = (value: string) => {
      const normalized = labelKey(value)
      return fieldLabels[position]!.some(label => config.mode === 'contains' ? normalized.includes(label) : normalized === label)
    }
    let candidates: Iterable<Candidate> = []
    if ('sheets' in document) {
      const excel = excelMatches(document.format, document.sheets, config, matches)
      if (excel.issue) return { ...result, status: 'error', issue: excel.issue }
      candidates = excel.candidates ?? []
    }
    else if (index && config.mode !== 'reference' && config.mode !== 'header') {
      const scope = config.scope
      if (scope.kind === 'sheet' || (scope.kind === 'page' && (!('pages' in document) || !document.pages.some(page => page.number === scope.page)))) {
        return { ...result, status: 'error', issue: 'invalidScope' }
      }
      candidates = textMatches(index, config, matches)
    }
    const seen = new Set<string>()
    let blank: SourceLocation | null = null
    let multipleBlanks = false
    for (const candidate of candidates) {
      const id = JSON.stringify([candidate.value, candidate.issue, candidate.source])
      if (seen.has(id)) continue
      if (candidate.value === null && !candidate.issue) {
        if (blank && JSON.stringify(blank) !== JSON.stringify(candidate.source)) multipleBlanks = true
        blank = candidate.source
        continue
      }
      seen.add(id)
      if (seen.size > limits.candidates) return { ...result, candidates: [], status: 'error', issue: 'tooManyCandidates' }
      characters += candidate.value?.length ?? 0
      if (characters > limits.characters * 2) throw new ExtractorError('tooLarge')
      result.candidates.push(candidate)
    }
    if (result.candidates.length === 1) return decided(result, result.candidates[0]!)
    if (result.candidates.length > 1) return { ...result, status: 'ambiguous' }
    return { ...result, source: multipleBlanks ? null : blank }
  })
}
