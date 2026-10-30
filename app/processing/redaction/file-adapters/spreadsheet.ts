import * as XLSX from 'xlsx'
import type { CellObject, WorkBook, WorkSheet } from 'xlsx'
import type { TextSegment } from '../types'
import { isSensitiveField, REDACTION_LIMITS as limits, RedactionError } from '../validation'
import { readOfficeZip } from './archive'
import { parseXml } from './xml'
import { preflightCompound } from './compound'
import type { FileDocument, SegmentUpdate, WarningCode } from './types'

interface ScalarCell { address: string, type: 's' | 'n' | 'b' | 'e', value: string | number | boolean, segmentId?: string }
interface DataSheet { name: string, hidden: 0 | 1 | 2, cells: ScalarCell[], nameId: string }
const utf8 = new TextDecoder('utf-8', { fatal: true })

function preflightXlsx(bytes: Uint8Array): Map<string, Set<string>> {
  const parts = readOfficeZip(bytes)
  if (!parts.has('[Content_Types].xml') || !parts.has('xl/workbook.xml') || !parts.has('xl/_rels/workbook.xml.rels')) throw new RedactionError('invalidFile')
  const types = parseXml(parts.get('[Content_Types].xml')!)
  if (!Array.from(types.getElementsByTagName('Override')).some(element => element.getAttribute('ContentType') === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml')) throw new RedactionError('invalidFile')
  for (const [name, part] of parts) if (/\.(xml|rels)$/.test(name) && /<!DOCTYPE|<!ENTITY/i.test(utf8.decode(part))) throw new RedactionError('unsafeOffice')
  const workbook = parseXml(parts.get('xl/workbook.xml')!), relations = parseXml(parts.get('xl/_rels/workbook.xml.rels')!)
  const targets = new Map(Array.from(relations.getElementsByTagName('Relationship')).filter(element => element.getAttribute('TargetMode') !== 'External').map(element => [element.getAttribute('Id'), element.getAttribute('Target')]))
  const missing = new Map<string, Set<string>>()
  for (const sheet of Array.from(workbook.getElementsByTagName('sheet'))) {
    const id = sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
    const target = targets.get(id)
    if (!target) throw new RedactionError('unsafeOffice')
    const partName = decodeURIComponent(new URL(target, 'https://local.invalid/xl/workbook.xml').pathname.slice(1))
    const xml = parts.get(partName)
    if (!xml) throw new RedactionError('invalidFile')
    const cells = new Set<string>()
    for (const match of utf8.decode(xml).matchAll(/<c\b[^>]*\br="([A-Z]+\d+)"[^>]*>([\s\S]*?)<\/c>/g)) {
      if (/<f(?:\s|>)/.test(match[2]!) && !/<v(?:\s|>)/.test(match[2]!)) cells.add(match[1]!)
    }
    missing.set(sheet.getAttribute('name') ?? '', cells)
  }
  return missing
}

async function preflightXls(bytes: Uint8Array): Promise<void> {
  preflightCompound(bytes)
  const CFB = await import('cfb/cfb.js')
  const container = CFB.read(bytes, { type: 'array' })
  if (CFB.find(container, 'EncryptedPackage') || CFB.find(container, 'EncryptionInfo')) throw new RedactionError('encrypted')
  const entry = CFB.find(container, 'Workbook') ?? CFB.find(container, 'Book')
  if (!entry?.content) throw new RedactionError('invalidFile')
  const data = new Uint8Array(entry.content as Uint8Array), view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  if (data.length < 8 || view.getUint16(0, true) !== 0x0809 || view.getUint16(4, true) !== 0x0600) throw new RedactionError('unsupportedOffice')
  for (let offset = 0; offset + 4 <= data.length;) {
    const type = view.getUint16(offset, true), length = view.getUint16(offset + 2, true)
    if (!type && !length) break
    if (type === 0x002f) throw new RedactionError('encrypted')
    if (offset + 4 + length > data.length) throw new RedactionError('invalidFile')
    offset += length + 4
  }
}

function read(bytes: Uint8Array): WorkBook {
  try { return XLSX.read(bytes, { type: 'array', dense: false, cellFormula: true, cellHTML: false, cellStyles: false, bookVBA: false, cellDates: false }) }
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

export async function parseSpreadsheet(bytes: Uint8Array, format: 'xls' | 'xlsx'): Promise<FileDocument> {
  const ole = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b
  if (format === 'xlsx' && ole) throw new RedactionError('encrypted')
  if ((format === 'xls' && !ole) || (format === 'xlsx' && !zip)) throw new RedactionError('invalidFile')
  const missing = format === 'xlsx' ? preflightXlsx(bytes) : (await preflightXls(bytes), new Map<string, Set<string>>())
  const original = read(bytes)
  if (!original.SheetNames.length || original.SheetNames.length > limits.sheets) throw new RedactionError('tooLarge')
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
      if (cell.f && (cell.v === undefined || missing.get(name)?.has(address))) { warnings.add('formulaMissing'); continue }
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
