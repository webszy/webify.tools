import { zipSync } from 'fflate'
import type { Document, Element } from '@xmldom/xmldom'
import { readOfficeZip } from '../redaction/file-adapters/archive'
import { elements, parseMetadataXml, serializeMetadataXml } from './xml'
import { MetadataError, validateMetadata, type DocumentFormat, type InspectionResult, type MetadataEntry, type MetadataWarning } from './types'

const CP = 'http://schemas.openxmlformats.org/package/2006/metadata/core-properties'
const DC = 'http://purl.org/dc/elements/1.1/'
const DCT = 'http://purl.org/dc/terms/'
const CT = 'http://schemas.openxmlformats.org/package/2006/content-types'
const REL = 'http://schemas.openxmlformats.org/package/2006/relationships'
const macroType = /macroEnabled|vbaProject|vbaData|macrosheet/i
const EP = ['http://schemas.openxmlformats.org/officeDocument/2006/extended-properties', 'http://purl.oclc.org/ooxml/officeDocument/extendedProperties']
const CUSTOM = ['http://schemas.openxmlformats.org/officeDocument/2006/custom-properties', 'http://purl.oclc.org/ooxml/officeDocument/customProperties']
const propertyTypes = {
  'application/vnd.openxmlformats-package.core-properties+xml': 'core',
  'application/vnd.openxmlformats-officedocument.extended-properties+xml': 'app',
  'application/vnd.openxmlformats-officedocument.custom-properties+xml': 'custom',
} as const
const formats = {
  docx: { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml', root: 'document', namespace: 'wordprocessingml' },
  xlsx: { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml', root: 'workbook', namespace: 'spreadsheetml' },
  pptx: { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml', root: 'presentation', namespace: 'presentationml' },
} as const

interface PropertyPart { path: string, kind: 'core' | 'app' | 'custom', document: Document }
interface OfficePackage {
  entries: Map<string, Uint8Array>
  parts: PropertyPart[]
  format: Exclude<DocumentFormat, 'pdf'>
  relativeLinks: boolean
  warnings: MetadataWarning[]
}
interface Property { node: Element, entry: MetadataEntry }

function unsafe(): never { throw new MetadataError('unsafeOffice') }

/** Resolve a package URI against the source part without permitting traversal out of the package. */
function resolvePart(source: string, target: string): string {
  let decoded: string
  try { decoded = decodeURIComponent(target.split('#')[0]!) }
  catch { return unsafe() }
  // eslint-disable-next-line no-control-regex -- Package URI validation.
  if (!decoded || /[\\\0-\x1f?:]/.test(decoded)) return unsafe()
  const parts = decoded.startsWith('/') ? [] : source.split('/').slice(0, -1)
  for (const part of decoded.split('/')) {
    if (part === '..') { if (!parts.length) return unsafe(); parts.pop() }
    else if (part && part !== '.') parts.push(part)
  }
  return parts.join('/')
}

function relationshipSource(path: string): string {
  if (path === '_rels/.rels') return ''
  if (path.startsWith('_rels/') && path.endsWith('.rels')) return path.slice(6, -5)
  const marker = path.lastIndexOf('/_rels/')
  if (marker < 0 || !path.endsWith('.rels')) return unsafe()
  return `${path.slice(0, marker)}/${path.slice(marker + 7, -5)}`
}

function openOffice(bytes: Uint8Array, expected: Exclude<DocumentFormat, 'pdf'>): OfficePackage {
  let entries: Map<string, Uint8Array>
  try { entries = readOfficeZip(bytes) }
  catch { throw new MetadataError('unsafeArchive') }
  const xml = new Map<string, Document>()
  // Every XML part is checked, including relationships and custom XML. No external resources are loaded.
  for (const [path, content] of entries) {
    if (/vbaProject|vbaData|(?:^|\/)(?:intl)?macrosheets?\//i.test(path)) throw new MetadataError('macros')
    if (/^_xmlsignatures\/|origin\.sigs$/i.test(path)) throw new MetadataError('signed')
    if (path.includes('//')) return unsafe()
    if (/\.(?:xml|rels|vml)$/i.test(path)) xml.set(path, parseMetadataXml(content))
  }
  const contentTypes = xml.get('[Content_Types].xml')?.documentElement
  if (!contentTypes || contentTypes.namespaceURI !== CT || contentTypes.localName !== 'Types') return unsafe()
  const overrides = new Map<string, string>()
  const defaults = new Map<string, string>()
  const parts: PropertyPart[] = []
  for (const node of elements(contentTypes)) {
    if (node.namespaceURI !== CT || elements(node).length) return unsafe()
    const type = node.getAttribute('ContentType') ?? ''
    if (!/^[^\s/]+\/[^\s/]+$/.test(type)) return unsafe()
    if (/digital-signature/i.test(type)) throw new MetadataError('signed')
    if (node.localName === 'Override') {
      const name = node.getAttribute('PartName') ?? ''
      if (!name.startsWith('/') || name.includes('#') || name.endsWith('/') || node.hasAttribute('Extension')) return unsafe()
      const path = resolvePart('', name)
      if (path === '[Content_Types].xml' || !entries.has(path) || overrides.has(path)) return unsafe()
      overrides.set(path, type)
    }
    else if (node.localName === 'Default') {
      const extension = (node.getAttribute('Extension') ?? '').toLowerCase()
      if (!extension || /[\s./\\]/.test(extension) || node.hasAttribute('PartName') || defaults.has(extension)) return unsafe()
      defaults.set(extension, type)
    }
    else return unsafe()
  }
  // A default may be unused (e.g. binary workbooks in ordinary XLSX). Check every
  // actual part, including unreferenced parts, with Override taking precedence.
  const mainTypes = new Set(Object.values(formats).map(value => value.type as string))
  const mainParts: string[] = []
  for (const [path, content] of entries) {
    if (path.endsWith('/') || path === '[Content_Types].xml') continue
    const extension = /\.([^./]+)$/.exec(path)?.[1]?.toLowerCase()
    const type = overrides.get(path) ?? (extension && defaults.get(extension))
    if (!type) return unsafe()
    if (macroType.test(type)) throw new MetadataError('macros')
    if (mainTypes.has(type)) mainParts.push(path)
    const kind = propertyTypes[type as keyof typeof propertyTypes]
    if (!kind) continue
    const document = xml.get(path) ?? parseMetadataXml(content)
    xml.set(path, document)
    parts.push({ path, kind, document })
  }
  const definition = formats[expected]
  const [mainPath] = mainParts
  if (mainParts.length !== 1 || !mainPath || overrides.get(mainPath) !== definition.type) throw new MetadataError('mismatch')
  let relativeLinks = false
  let mainPart = ''
  const sheetIds = new Set<string>()
  const rootPropertyParts = new Map<string, PropertyPart['kind']>()
  for (const [path, document] of xml) {
    if (!/\.rels$/i.test(path)) continue
    const source = relationshipSource(path)
    if (source && !entries.has(source)) return unsafe()
    const root = document.documentElement
    if (!root || root.localName !== 'Relationships' || root.namespaceURI !== REL) return unsafe()
    const ids = new Set<string>()
    for (const node of elements(root)) {
      const id = node.getAttribute('Id') ?? ''
      const target = node.getAttribute('Target') ?? ''
      const type = node.getAttribute('Type') ?? ''
      if (node.localName !== 'Relationship' || node.namespaceURI !== REL || elements(node).length || !id || ids.has(id) || !target || !type) return unsafe()
      ids.add(id)
      if (/digital-signature/i.test(type)) throw new MetadataError('signed')
      if (macroType.test(type)) throw new MetadataError('macros')
      const propertyKind = type.endsWith('/metadata/core-properties') ? 'core'
        : /\/extended-properties$/.test(type) ? 'app'
        : /\/custom-properties$/.test(type) ? 'custom' : undefined
      const mode = node.getAttribute('TargetMode')
      if (mode === 'External') {
        if (propertyKind || !source && /\/officeDocument$/.test(type)) return unsafe()
        if (!/^[a-z][a-z\d+.-]*:|^\/\//i.test(target)) relativeLinks = true
        continue
      }
      if (mode && mode !== 'Internal') return unsafe()
      const resolved = resolvePart(source, target)
      if (!entries.has(resolved) || resolved.endsWith('/')) return unsafe()
      if (source === mainPath && /\/(?:worksheet|chartsheet|dialogsheet)$/.test(type)) sheetIds.add(id)
      if (!source && /\/officeDocument$/.test(type)) {
        if (mainPart) return unsafe()
        mainPart = resolved
      }
      if (propertyKind) {
        if (source || rootPropertyParts.has(resolved) || !parts.some(part => part.path === resolved && part.kind === propertyKind)) return unsafe()
        rootPropertyParts.set(resolved, propertyKind)
      }
    }
  }
  if (!xml.has('_rels/.rels') || mainPart !== mainPath) return unsafe()
  const main = xml.get(mainPart)?.documentElement
  const mainNamespaces = [`http://schemas.openxmlformats.org/${definition.namespace}/2006/main`, `http://purl.oclc.org/ooxml/${definition.namespace}/main`]
  if (!main || main.localName !== definition.root || !mainNamespaces.includes(main.namespaceURI ?? '')) return unsafe()
  if (expected === 'xlsx') {
    // A missing relationship record cannot be detected by checking its target.
    for (const sheet of Array.from(main.getElementsByTagNameNS(main.namespaceURI, 'sheet'))) {
      const id = sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
        ?? sheet.getAttributeNS('http://purl.oclc.org/ooxml/officeDocument/relationships', 'id')
      if (!id || !sheetIds.has(id)) return unsafe()
    }
  }
  for (const path of ['docProps/core.xml', 'docProps/app.xml', 'docProps/custom.xml']) {
    if (entries.has(path) && !parts.some(part => part.path === path)) return unsafe()
  }
  const kinds = new Set<string>()
  for (const part of parts) {
    if (rootPropertyParts.get(part.path) !== part.kind || kinds.has(part.kind)) return unsafe()
    kinds.add(part.kind)
    const root = part.document.documentElement!
    const namespaces = part.kind === 'core' ? [CP] : part.kind === 'app' ? EP : CUSTOM
    if (!namespaces.includes(root.namespaceURI ?? '') || root.localName !== (part.kind === 'core' ? 'coreProperties' : 'Properties')) return unsafe()
    if (part.kind === 'app' && elements(root).some(node => EP.includes(node.namespaceURI ?? '') && node.localName === 'DigSig' && node.textContent?.trim())) throw new MetadataError('signed')
  }
  // A Word field may also use HyperlinkBase. Keep the base when its semantics could affect links.
  for (const document of xml.values()) {
    for (const node of Array.from(document.getElementsByTagName('*'))) {
      if (node.localName === 'instrText' && /\bHYPERLINK\b/i.test(node.textContent ?? '')
        || node.localName === 'fldSimple' && Array.from(node.attributes).some(attribute => attribute.localName === 'instr' && /\bHYPERLINK\b/i.test(attribute.value))) relativeLinks = true
    }
  }
  const warnings: MetadataWarning[] = ['scope']
  if ([...entries.keys()].some(path => /^customXml\//i.test(path))) warnings.push('customXml')
  return { entries, parts, format: expected, relativeLinks, warnings }
}

const coreFields: Record<string, Record<string, string>> = {
  [DC]: { title: 'title', subject: 'subject', creator: 'author', description: 'description', identifier: 'identifier', language: 'language' },
  [DCT]: { created: 'created', modified: 'modified' },
  [CP]: { keywords: 'keywords', lastModifiedBy: 'lastModifiedBy', revision: 'revision', category: 'category', contentStatus: 'contentStatus', lastPrinted: 'lastPrinted', identifier: 'identifier', version: 'version' },
}
const extendedFields: Record<string, string> = { Company: 'company', Manager: 'manager', HyperlinkBase: 'hyperlinkBase', Application: 'application', AppVersion: 'appVersion', Template: 'template', TotalTime: 'editingTime' }

function properties(office: OfficePackage): Property[] {
  const result: Property[] = []
  for (const part of office.parts) {
    const occurrences = new Map<string, number>()
    for (const node of elements(part.document.documentElement!)) {
      const namespace = node.namespaceURI ?? ''
      let label: string | undefined
      const localName = node.localName ?? node.nodeName
      if (part.kind === 'core') label = coreFields[namespace]?.[localName]
      if (part.kind === 'app' && EP.includes(namespace)) label = extendedFields[localName]
      if (part.kind === 'custom' && CUSTOM.includes(namespace) && node.localName === 'property') label = 'custom'
      const preservesBase = part.kind === 'app' && label === 'hyperlinkBase' && office.relativeLinks
      const value = node.textContent ?? ''
      const location = `${namespace}|${localName}|${part.kind === 'custom' ? node.getAttribute('pid') : ''}`
      const occurrence = occurrences.get(location) ?? 0
      occurrences.set(location, occurrence + 1)
      // Empty properties still count as a real supported location and are removed.
      result.push({
        node,
        entry: {
          key: `${part.path}|${location}|${occurrence}`,
          label: label ?? 'other',
          name: label === 'custom' ? node.getAttribute('name') ?? localName : label ? undefined : localName,
          value,
          source: part.path,
          removable: Boolean(label) && !preservesBase,
        },
      })
    }
  }
  validateMetadata(result.map(property => property.entry))
  return result
}

function inspection(office: OfficePackage): InspectionResult {
  const metadata = properties(office).map(property => property.entry)
  const warnings = [...office.warnings]
  if (metadata.some(entry => !entry.removable && entry.label === 'other')) warnings.push('unknownProperties')
  if (metadata.some(entry => !entry.removable && entry.label === 'hyperlinkBase')) warnings.push('relativeLinks')
  return { format: office.format, metadata, warnings }
}

export function inspectOffice(bytes: Uint8Array, format: Exclude<DocumentFormat, 'pdf'>): InspectionResult {
  return inspection(openOffice(bytes, format))
}

export function cleanOffice(bytes: Uint8Array, format: Exclude<DocumentFormat, 'pdf'>): Uint8Array {
  const office = openOffice(bytes, format)
  const changed = new Set<string>()
  for (const { node, entry } of properties(office)) {
    if (!entry.removable) continue
    node.parentNode!.removeChild(node)
    changed.add(entry.source)
  }
  for (const part of office.parts) {
    if (changed.has(part.path)) office.entries.set(part.path, serializeMetadataXml(part.document))
  }
  // Keep custom.xml and its empty Properties root. All relationships and content types remain valid.
  // Stored entries avoid introducing a highly compressed output that would exceed the input safety ratio.
  return zipSync(Object.fromEntries(office.entries), { level: 0, mtime: new Date('1980-01-01T12:00:00Z') })
}

/** Independently reopen both packages and compare every non-property part byte for byte. */
export function verifyOfficeStructure(original: Uint8Array, output: Uint8Array, format: Exclude<DocumentFormat, 'pdf'>): void {
  const before = openOffice(original, format)
  const after = openOffice(output, format)
  if (before.entries.size !== after.entries.size) throw new MetadataError('verificationFailed')
  const targets = new Set(before.parts.map(part => part.path))
  for (const [path, content] of before.entries) {
    const actual = after.entries.get(path)
    if (!actual) throw new MetadataError('verificationFailed')
    if (targets.has(path)) continue
    if (actual.length !== content.length || actual.some((value, index) => value !== content[index])) throw new MetadataError('verificationFailed')
  }
  // Verify preserved functional/unknown properties, including worksheet titles and structural statistics.
  const retained = (office: OfficePackage) => properties(office).filter(item => !item.entry.removable).map(item => `${item.entry.source}|${item.node.toString()}`)
  if (JSON.stringify(retained(before)) !== JSON.stringify(retained(after))) throw new MetadataError('verificationFailed')
}
