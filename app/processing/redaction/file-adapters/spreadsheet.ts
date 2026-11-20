import * as XLSX from 'xlsx'
import type { CellObject, WorkBook, WorkSheet } from 'xlsx'
import type { TextSegment } from '../types'
import { isSensitiveField, REDACTION_LIMITS as limits, RedactionError } from '../validation'
import { readOfficeZip } from './archive'
import { children, parseXml } from './xml'
import { preflightCompound } from './compound'
import type { FileDocument, SegmentUpdate, WarningCode } from './types'

interface ScalarCell { address: string, type: 's' | 'n' | 'b' | 'e', value: string | number | boolean, segmentId?: string }
interface DataSheet { name: string, hidden: 0 | 1 | 2, cells: ScalarCell[], nameId: string }
const utf8 = new TextDecoder('utf-8', { fatal: true })

function validCache(value: string | undefined, type: string | null): boolean {
  if (type === 'str') return value !== undefined
  if (!value?.trim()) return false
  if (type === 'b') return /^(?:0|1|false|true)$/.test(value.trim())
  if (type === 's') return /^\d+$/.test(value.trim())
  if (type === 'd') return Number.isFinite(Date.parse(value))
  if (!type || type === 'n') return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(value.trim()) && Number.isFinite(Number(value))
  return type === 'e'
}

function preflightXlsx(bytes: Uint8Array) {
  const parts = readOfficeZip(bytes)
  if (!parts.has('[Content_Types].xml') || !parts.has('xl/workbook.xml') || !parts.has('xl/_rels/workbook.xml.rels')) throw new RedactionError('invalidFile')
  const types = parseXml(parts.get('[Content_Types].xml')!)
  if (!Array.from(types.getElementsByTagName('Override')).some(element => element.getAttribute('ContentType') === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml')) throw new RedactionError('invalidFile')
  for (const [name, part] of parts) if (/\.(xml|rels)$/.test(name) && /<!DOCTYPE|<!ENTITY/i.test(utf8.decode(part))) throw new RedactionError('unsafeOffice')
  const workbook = parseXml(parts.get('xl/workbook.xml')!), relations = parseXml(parts.get('xl/_rels/workbook.xml.rels')!)
  const targets = new Map(Array.from(relations.getElementsByTagName('Relationship')).filter(element => element.getAttribute('TargetMode') !== 'External').map(element => [element.getAttribute('Id'), element.getAttribute('Target')]))
  const missing = new Map<string, Set<string>>()
  const blanks = new Map<string, Set<string>>()
  const sheets = Array.from(workbook.getElementsByTagNameNS('*', 'sheet'))
  if (!sheets.length || sheets.length > limits.sheets) throw new RedactionError('tooLarge')
  let cellCount = 0
  for (const sheet of sheets) {
    const id = sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
      || sheet.getAttributeNS('http://purl.oclc.org/ooxml/officeDocument/relationships', 'id')
    const target = targets.get(id)
    if (!target) throw new RedactionError('unsafeOffice')
    const resolved = new URL(target, 'https://local.invalid/xl/workbook.xml')
    if (resolved.origin !== 'https://local.invalid' || resolved.search || resolved.hash) throw new RedactionError('unsafeOffice')
    const partName = decodeURIComponent(resolved.pathname.slice(1))
    const xml = parts.get(partName)
    if (!xml) throw new RedactionError('invalidFile')
    const root = parseXml(xml).documentElement
    if (!root) throw new RedactionError('invalidFile')
    const name = sheet.getAttribute('name') ?? ''
    const pending = new Set<string>()
    const empty = new Set<string>()
    const data = children(root).find(element => element.localName === 'sheetData')
    let rowNumber = 0
    for (const row of data ? children(data) : []) {
      if (row.localName !== 'row') continue
      rowNumber = row.hasAttribute('r') ? Number(row.getAttribute('r')) : rowNumber + 1
      if (!Number.isInteger(rowNumber) || rowNumber < 1 || rowNumber > 1048576) throw new RedactionError('invalidFile')
      let column = 0
      for (const cell of children(row)) {
        if (cell.localName !== 'c') continue
        if (++cellCount > limits.cells) throw new RedactionError('tooLarge')
        const address = cell.getAttribute('r') || XLSX.utils.encode_cell({ r: rowNumber - 1, c: column })
        if (!/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(address)) throw new RedactionError('invalidFile')
        const position = XLSX.utils.decode_cell(address)
        if (position.r !== rowNumber - 1 || position.c > 16383) throw new RedactionError('invalidFile')
        column = position.c + 1
        const content = children(cell)
        const value = content.find(element => element.localName === 'v')?.textContent ?? undefined
        const type = cell.getAttribute('t')
        if (content.some(element => element.localName === 'f')) {
          if (!validCache(value, type)) pending.add(address)
        }
        else if (type === 'b' && !value?.trim()) empty.add(address)
      }
    }
    missing.set(name, pending)
    blanks.set(name, empty)
  }
  return { missing, blanks }
}

async function preflightXls(bytes: Uint8Array): Promise<Map<number, Set<string>>> {
  preflightCompound(bytes)
  const CFB = await import('cfb/cfb.js')
  const container = CFB.read(bytes, { type: 'array' })
  if (CFB.find(container, 'EncryptedPackage') || CFB.find(container, 'EncryptionInfo')) throw new RedactionError('encrypted')
  const entry = CFB.find(container, 'Workbook') ?? CFB.find(container, 'Book')
  if (!entry?.content) throw new RedactionError('invalidFile')
  const content = entry.content as Uint8Array
  const data = content instanceof Uint8Array ? content : new Uint8Array(content)
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  if (data.length < 8 || view.getUint16(0, true) !== 0x0809 || view.getUint16(4, true) !== 0x0600) throw new RedactionError('unsupportedOffice')
  const starts = new Map<number, number>(), missing = new Map<number, Set<string>>()
  let sheet: number | undefined
  let count = 0
  for (let offset = 0; offset + 4 <= data.length;) {
    const type = view.getUint16(offset, true), length = view.getUint16(offset + 2, true)
    if (!type && !length) break
    if (type === 0x002f) throw new RedactionError('encrypted')
    const start = offset + 4, end = start + length
    if (end > data.length) throw new RedactionError('invalidFile')
    if (type === 0x0085) {
      if (length < 8) throw new RedactionError('invalidFile')
      if (starts.size >= limits.sheets) throw new RedactionError('tooLarge')
      const position = view.getUint32(start, true)
      if (position <= offset || position >= data.length || starts.has(position)) throw new RedactionError('invalidFile')
      starts.set(position, starts.size)
    }
    else if (type === 0x0809 && starts.has(offset)) sheet = starts.get(offset)
    else if (type === 0x000a) sheet = undefined
    else if (sheet !== undefined && [0x0006, 0x0206, 0x0406, 0x0203, 0x0204, 0x0205, 0x027e, 0x00fd, 0x00bd].includes(type)) {
      if (length < 6) throw new RedactionError('invalidFile')
      const first = view.getUint16(start + 2, true)
      const last = type === 0x00bd ? view.getUint16(end - 2, true) : first
      if (last < first || last >= 256 || (type === 0x00bd && length !== (last - first + 1) * 6 + 6)) throw new RedactionError('invalidFile')
      count += last - first + 1
      if (count > limits.cells) throw new RedactionError('tooLarge')
      if ([0x0006, 0x0206, 0x0406].includes(type)) {
        if (length < 22) throw new RedactionError('invalidFile')
        if (view.getUint16(start + 12, true) === 0xffff && view.getUint8(start + 6) === 0
          && (end + 4 > data.length || ![0x0007, 0x0207].includes(view.getUint16(end, true)))) {
          const cells = missing.get(sheet) ?? new Set<string>()
          cells.add(XLSX.utils.encode_cell({ r: view.getUint16(start, true), c: view.getUint16(start + 2, true) }))
          missing.set(sheet, cells)
        }
      }
    }
    offset = end
  }
  return missing
}

function read(bytes: Uint8Array, valuesOnly = false): WorkBook {
  try { return XLSX.read(bytes, { type: 'array', dense: false, cellFormula: !valuesOnly, cellHTML: false, cellStyles: false, bookVBA: false, cellDates: valuesOnly, cellNF: valuesOnly }) }
  catch { throw new RedactionError('invalidFile') }
}

function cellType(cell: CellObject): ScalarCell['type'] | null {
  if (typeof cell.v === 'string') return 's'
  if (typeof cell.v === 'boolean') return 'b'
  if (typeof cell.v === 'number' && Number.isFinite(cell.v)) return cell.t === 'e' ? 'e' : 'n'
  return null
}

function safeSheetName(name: string, used: Set<string>, index: number): string {
  // Excel names cannot contain [REDACTED]'s brackets; use a neutral valid label.
  // eslint-disable-next-line no-control-regex -- Excel sheet names cannot contain control characters.
  let value = name.replace(/[\\/*?:[\]\u0000-\u001f]/g, '_').replace(/^'+|'+$/g, '').slice(0, 31) || `Sheet ${index + 1}`
  if (used.has(value.toLowerCase())) value = `Sheet ${index + 1}`
  for (let suffix = 1; used.has(value.toLowerCase()); suffix++) value = `Sheet ${index + 1}_${suffix}`
  used.add(value.toLowerCase())
  return value
}

export async function readSpreadsheetWorkbook(bytes: Uint8Array, format: 'xls' | 'xlsx', valuesOnly = false) {
  const ole = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b
  if (format === 'xlsx' && ole) throw new RedactionError('encrypted')
  if ((format === 'xls' && !ole) || (format === 'xlsx' && !zip)) throw new RedactionError('invalidFile')
  const xlsx = format === 'xlsx' ? preflightXlsx(bytes) : undefined
  const missingXls = format === 'xls' ? await preflightXls(bytes) : undefined
  const workbook = read(bytes, valuesOnly)
  if (!workbook.SheetNames.length || workbook.SheetNames.length > limits.sheets) throw new RedactionError('tooLarge')
  if (new Set(workbook.SheetNames.map(name => name.toLowerCase())).size !== workbook.SheetNames.length) throw new RedactionError('invalidFile')
  const missing = xlsx?.missing ?? new Map([...missingXls ?? []].map(([index, cells]) => [workbook.SheetNames[index]!, cells]))
  return { workbook, missing, blanks: xlsx?.blanks }
}

export async function parseSpreadsheet(bytes: Uint8Array, format: 'xls' | 'xlsx'): Promise<FileDocument> {
  const { workbook: original, missing } = await readSpreadsheetWorkbook(bytes, format)
  const segments: TextSegment[] = [], sheets: DataSheet[] = []
  const warnings = new Set<WarningCode>(['spreadsheetRebuild', 'metadataRemoved'])
  let cellCount = 0
  for (const [index, name] of original.SheetNames.entries()) {
    const sheet = original.Sheets[name]
    if (!sheet) throw new RedactionError('invalidFile')
    const hidden = original.Workbook?.Sheets?.[index]?.Hidden ?? 0
    if (hidden) warnings.add('hiddenSheets')
    const nameId = `sheet:${index}`
    segments.push({ id: nameId, text: name, location: { kind: 'sheet', sheet: name, sheetIndex: index } })
    const cells: ScalarCell[] = []
    let minRow = Infinity, maxRow = 0, minColumn = Infinity, maxColumn = 0
    for (const address of Object.keys(sheet).filter(key => !key.startsWith('!'))) {
      if (++cellCount > limits.cells || !/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(address)) throw new RedactionError('tooLarge')
      const position = XLSX.utils.decode_cell(address)
      if (position.r >= (format === 'xls' ? 65536 : 1048576) || position.c >= (format === 'xls' ? 256 : 16384)) throw new RedactionError('tooLarge')
      minRow = Math.min(minRow, position.r); maxRow = Math.max(maxRow, position.r)
      minColumn = Math.min(minColumn, position.c); maxColumn = Math.max(maxColumn, position.c)
      if ((maxRow - minRow + 1) * (maxColumn - minColumn + 1) > limits.sheetArea) throw new RedactionError('tooLarge')
      const cell = sheet[address] as CellObject
      if (missing.get(name)?.has(address) || (cell.f && cell.v === undefined)) { warnings.add('formulaMissing'); continue }
      const type = cellType(cell)
      if (!type) continue
      if (typeof cell.v === 'string' && cell.v.length > limits.cellCharacters) throw new RedactionError('tooLarge')
      const scalar: ScalarCell = { address, type, value: cell.v as string | number | boolean }
      if (type === 's' || type === 'n') {
        scalar.segmentId = `cell:${index}:${address}`
        const header = sheet[XLSX.utils.encode_cell({ r: 0, c: position.c })] as CellObject | undefined
        const label = sheet[XLSX.utils.encode_cell({ r: position.r, c: Math.max(0, position.c - 1) })] as CellObject | undefined
        const sensitiveField = position.r > 0 && typeof header?.v === 'string' && isSensitiveField(header.v)
          || position.c > 0 && typeof label?.v === 'string' && isSensitiveField(label.v)
        segments.push({ id: scalar.segmentId, text: String(cell.v), sensitiveField, location: { kind: 'cell', sheet: name, sheetIndex: index, cell: address } })
        if (type === 'n') warnings.add('numericCells')
      }
      cells.push(scalar)
    }
    sheets.push({ name, hidden, cells, nameId })
  }
  if (sheets.every(sheet => sheet.hidden)) throw new RedactionError('unsafeOffice')

  function rebuild(updates: ReadonlyMap<string, SegmentUpdate>): WorkBook {
    const output = XLSX.utils.book_new(), names = new Set<string>()
    output.Workbook = { Sheets: [] }
    sheets.forEach((sheet, index) => {
      const name = safeSheetName(updates.get(sheet.nameId)!.text, names, index)
      const data: WorkSheet = Object.create(null)
      let range: XLSX.Range | undefined
      for (const cell of sheet.cells) {
        const value = cell.segmentId ? updates.get(cell.segmentId)!.text : String(cell.value)
        const changed = !!cell.segmentId && value !== String(cell.value)
        if (value.length > limits.cellCharacters) throw new RedactionError('tooLarge')
        data[cell.address] = changed ? { t: 's', v: value } : { t: cell.type, v: cell.value }
        const position = XLSX.utils.decode_cell(cell.address)
        if (!range) range = { s: { ...position }, e: { ...position } }
        else { range.s.r = Math.min(range.s.r, position.r); range.s.c = Math.min(range.s.c, position.c); range.e.r = Math.max(range.e.r, position.r); range.e.c = Math.max(range.e.c, position.c) }
      }
      if (range) data['!ref'] = XLSX.utils.encode_range(range)
      XLSX.utils.book_append_sheet(output, data, name)
      output.Workbook!.Sheets!.push({ name, Hidden: sheet.hidden })
    })
    return output
  }

  return {
    format, outputFormat: format, mime: format === 'xls' ? 'application/vnd.ms-excel' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    segments, warnings: [...warnings], confirmation: 'rebuild',
    async write(updates) { return new Uint8Array(XLSX.write(rebuild(updates), { type: 'array', bookType: format === 'xls' ? 'biff8' : 'xlsx', compression: false, bookSST: false })) },
    async verify(output, updates) {
      if (format === 'xlsx') {
        const parts = readOfficeZip(output)
        // A fresh writer may add default styles/properties, but never source objects or relations.
        const allowed = new Set(['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/theme/theme1.xml', 'xl/styles.xml', 'xl/metadata.xml', 'xl/workbook.xml', 'docProps/app.xml', 'docProps/core.xml', ...sheets.map((_sheet, index) => `xl/worksheets/sheet${index + 1}.xml`)])
        if ([...parts.keys()].some(name => !allowed.has(name))) throw new RedactionError('validationFailed')
      }
      else {
        await preflightXls(output)
        const CFB = await import('cfb/cfb.js'), container = CFB.read(output, { type: 'array' })
        if (container.FileIndex.some(entry => entry.type === 2 && !['Workbook', '\u0001Sh33tJ5'].includes(entry.name))) throw new RedactionError('validationFailed')
      }
      const expected = rebuild(updates), actual = read(output)
      if (actual.SheetNames.length !== expected.SheetNames.length || actual.SheetNames.some((name, index) => name !== expected.SheetNames[index])) throw new RedactionError('validationFailed')
      for (const [index, name] of expected.SheetNames.entries()) {
        const a = actual.Sheets[name]!, e = expected.Sheets[name]!
        const addresses = Object.keys(e).filter(key => !key.startsWith('!'))
        const actualAddresses = Object.keys(a).filter(key => !key.startsWith('!') && cellType(a[key] as CellObject))
        if (actualAddresses.length !== addresses.length || actual.Workbook?.Sheets?.[index]?.Hidden !== expected.Workbook?.Sheets?.[index]?.Hidden) throw new RedactionError('validationFailed')
        for (const address of addresses) if (!a[address] || a[address].v !== e[address].v || cellType(a[address]) !== cellType(e[address]) || a[address].f || a[address].l || a[address].c) throw new RedactionError('validationFailed')
      }
      if (actual.vbaraw || actual.Workbook?.Names?.length) throw new RedactionError('validationFailed')
    },
  }
}
