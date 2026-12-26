import { EncryptedPDFError, PDFArray, PDFBool, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNull, PDFNumber, PDFRawStream, PDFRef, PDFString, type PDFObject } from 'pdf-lib'
import { Unzlib } from 'fflate'
import type { Attr, Document, Element } from '@xmldom/xmldom'
import { hasPdfSignature } from '../pdf/info'
import { elements, parseMetadataXml, serializeMetadataXml } from './xml'
import { METADATA_LIMITS, MetadataError, validateMetadata, type InspectionResult, type MetadataEntry, type MetadataWarning } from './types'

const METADATA = PDFName.of('Metadata')
const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#'
const XMLNS = 'http://www.w3.org/2000/xmlns/'
const XMP = 'adobe:ns:meta/'
const infoFields: Record<string, string> = {
  Title: 'title', Author: 'author', Subject: 'subject', Keywords: 'keywords',
  Creator: 'creator', Producer: 'producer', CreationDate: 'created', ModDate: 'modified', Trapped: 'trapped',
}
const xmpFields: Record<string, Record<string, string>> = {
  'http://purl.org/dc/elements/1.1/': { title: 'title', creator: 'author', description: 'description', subject: 'keywords', publisher: 'publisher', contributor: 'contributor', date: 'created', identifier: 'identifier', language: 'language' },
  'http://ns.adobe.com/pdf/1.3/': { Keywords: 'keywords', Producer: 'producer', Trapped: 'trapped' },
  'http://ns.adobe.com/xap/1.0/': { CreatorTool: 'creator', CreateDate: 'created', ModifyDate: 'modified', MetadataDate: 'metadataDate', Label: 'title', Nickname: 'nickname' },
  'http://ns.adobe.com/xap/1.0/mm/': { DocumentID: 'identifier', InstanceID: 'identifier', OriginalDocumentID: 'identifier', VersionID: 'version' },
  'http://ns.adobe.com/photoshop/1.0/': { AuthorsPosition: 'author', Credit: 'contributor', Source: 'source', Instructions: 'description', Headline: 'title', DateCreated: 'created' },
}
interface XmpProperty { node: Element | Attr, entry: MetadataEntry }
interface Xmp { document: Document, reference: PDFObject, properties: XmpProperty[] }

function resolvedDictionary(document: PDFDocument, value: PDFObject | undefined): PDFDict | undefined {
  if (!value) return
  const object = document.context.lookup(value)
  if (!(object instanceof PDFDict)) throw new MetadataError('invalidPdf')
  return object
}

/** Include direct dictionaries inside arrays and forms when checking signatures and object limits. */
function checkPdfObjects(document: PDFDocument): void {
  const pending = document.context.enumerateIndirectObjects().map(([, object]) => object)
  const visited = new Set<PDFObject>()
  while (pending.length) {
    const object = pending.pop()!
    if (visited.has(object)) continue
    visited.add(object)
    if (visited.size > METADATA_LIMITS.pdfObjects) throw new MetadataError('tooLarge')
    if (object instanceof PDFArray) {
      pending.push(...object.asArray())
      continue
    }
    const dictionary = object instanceof PDFDict ? object : object instanceof PDFRawStream ? object.dict : undefined
    if (!dictionary) continue
    const type = dictionary.lookup(PDFName.of('Type'))?.toString()
    const fieldType = dictionary.lookup(PDFName.of('FT'))?.toString()
    if (type === '/Sig' || type === '/DocTimeStamp' || fieldType === '/Sig'
      || dictionary.has(PDFName.of('ByteRange')) || dictionary.has(PDFName.of('DocMDP'))) throw new MetadataError('signed')
    pending.push(...dictionary.values())
  }
}

/** A metadata object shared with content cannot safely be deleted or rewritten. */
function assertPrivateMetadataObjects(document: PDFDocument): void {
  const info = document.context.trailerInfo.Info
  const metadata = document.catalog.get(METADATA)
  const targets = [info, metadata].filter((object): object is PDFObject => object !== undefined)
  const references = new Set(targets.filter(object => object instanceof PDFRef).map(object => object.toString()))
  const pending = document.context.enumerateIndirectObjects().map(([, object]) => object)
  const visited = new Set<PDFObject>()
  while (pending.length) {
    const object = pending.pop()!
    if (visited.has(object)) continue
    visited.add(object)
    const dictionary = object instanceof PDFDict ? object : object instanceof PDFRawStream ? object.dict : undefined
    const children = dictionary
      ? dictionary.entries().filter(([key]) => dictionary !== document.catalog || key !== METADATA).map(([, value]) => value)
      : object instanceof PDFArray ? object.asArray() : []
    for (const child of children) {
      if (targets.includes(child) || child instanceof PDFRef && references.has(child.toString())) throw new MetadataError('invalidPdf')
      if (!(child instanceof PDFRef)) pending.push(child)
    }
  }
}

export async function openMetadataPdf(bytes: Uint8Array): Promise<PDFDocument> {
  if (!hasPdfSignature(bytes)) throw new MetadataError('invalidPdf')
  try {
    const document = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: false, throwOnInvalidObject: true })
    if (document.isEncrypted || document.context.trailerInfo.Encrypt) throw new MetadataError('encrypted')
    const objects = document.context.enumerateIndirectObjects()
    if (objects.length > METADATA_LIMITS.pdfObjects || document.getPageCount() > METADATA_LIMITS.pdfPages) throw new MetadataError('tooLarge')
    if (!document.getPageCount()) throw new MetadataError('invalidPdf')
    checkPdfObjects(document)
    assertPrivateMetadataObjects(document)
    if (document.catalog.has(PDFName.of('Perms'))) throw new MetadataError('signed')
    const info = resolvedDictionary(document, document.context.trailerInfo.Info)
    if (info?.keys().some(key => /GTS_PDF[AX]/i.test(key.decodeText()))) throw new MetadataError('compliance')
    return document
  }
  catch (cause) {
    if (cause instanceof MetadataError) throw cause
    // pdf-lib 1.17.1 can return a plain Error. Match its full diagnostic, never a substring.
    if (cause instanceof EncryptedPDFError || (cause instanceof Error && cause.message === new EncryptedPDFError().message)) {
      throw new MetadataError('encrypted')
    }
    throw new MetadataError('invalidPdf')
  }
}

function xmp(document: PDFDocument): Xmp | undefined {
  const reference = document.catalog.get(METADATA)
  if (!reference) return
  try {
    const stream = document.context.lookup(reference)
    if (!(stream instanceof PDFRawStream) || stream.dict.get(PDFName.of('Subtype'))?.toString() !== '/XML'
      || stream.dict.get(PDFName.of('Type'))?.toString() !== '/Metadata') throw new MetadataError('unsupportedXmp')
    const xml = parseMetadataXml(readXmpStream(document, stream))
    const root = xml.documentElement!
    if (!(root.namespaceURI === RDF && root.localName === 'RDF')
      && !(root.namespaceURI === XMP && root.localName === 'xmpmeta')) throw new MetadataError('unsupportedXmp')
    const rdfRoots = root.namespaceURI === RDF ? [root] : elements(root)
    if (rdfRoots.some(node => node.namespaceURI !== RDF || node.localName !== 'RDF')) throw new MetadataError('unsupportedXmp')
    if (rdfRoots.length !== 1) throw new MetadataError('unsupportedXmp')
    // Removing standard properties would invalidate archival/conformance declarations.
    for (const node of Array.from(xml.getElementsByTagName('*'))) {
      if (/pdfa|pdfx/i.test(node.namespaceURI ?? '') || Array.from(node.attributes).some(attribute =>
        /pdfa|pdfx/i.test(attribute.namespaceURI ?? '')
        || attribute.namespaceURI === XMLNS && /pdfa|pdfx/i.test(attribute.value))) throw new MetadataError('compliance')
    }
    const properties: XmpProperty[] = []
    function addProperty(node: Element | Attr, location: string, label?: string) {
      const value = node.nodeType === 2 ? (node as Attr).value
        : (node as Element).getAttributeNS(RDF, 'resource') ?? node.textContent ?? ''
      properties.push({
        node,
        entry: {
          key: `${location}|${node.namespaceURI}|${node.localName}`,
          label: label ?? 'other',
          name: label ? undefined : node.nodeName,
          value,
          source: 'PDF XMP',
          removable: Boolean(label),
        },
      })
    }
    for (const attribute of Array.from(root.attributes).filter(attribute => attribute.namespaceURI !== XMLNS)) {
      addProperty(attribute, 'xmp-root', root.namespaceURI === XMP && attribute.localName === 'xmptk' ? 'creator' : undefined)
    }
    if (root !== rdfRoots[0]) {
      for (const attribute of Array.from(rdfRoots[0]!.attributes).filter(attribute => attribute.namespaceURI !== XMLNS)) {
        addProperty(attribute, 'xmp-rdf')
      }
    }
    for (const [index, description] of elements(rdfRoots[0]!).entries()) {
      if (description.namespaceURI !== RDF || description.localName !== 'Description') throw new MetadataError('unsupportedXmp')
      const nodes: Array<Element | Attr> = [
        ...Array.from(description.attributes).filter(attribute => attribute.namespaceURI !== XMLNS
          && !(attribute.namespaceURI === RDF && attribute.localName === 'about' && !attribute.value)),
        ...elements(description),
      ]
      const occurrences = new Map<string, number>()
      for (const node of nodes) {
        const label = xmpFields[node.namespaceURI ?? '']?.[node.localName ?? node.nodeName]
        const name = `${node.namespaceURI}|${node.localName}`
        const occurrence = occurrences.get(name) ?? 0
        occurrences.set(name, occurrence + 1)
        addProperty(node, `xmp|${index}|${occurrence}`, label)
      }
    }
    return { document: xml, reference, properties }
  }
  catch (cause) {
    if (cause instanceof MetadataError && ['tooLarge', 'compliance'].includes(cause.code)) throw cause
    throw new MetadataError('unsupportedXmp')
  }
}

/** Inflate in bounded chunks so a compressed XMP packet cannot allocate an unbounded DOM input. */
function readXmpStream(document: PDFDocument, stream: PDFRawStream): Uint8Array {
  const filter = document.context.lookup(stream.dict.get(PDFName.of('Filter')))
  if (!filter || filter === PDFNull) return stream.contents
  const filters = filter instanceof PDFArray ? filter.asArray() : [filter]
  const parameters = document.context.lookup(stream.dict.get(PDFName.of('DecodeParms')))
  if (filters.length !== 1 || !['/FlateDecode', '/Fl'].includes(document.context.lookup(filters[0])?.toString() ?? '')
    || parameters && parameters !== PDFNull) throw new MetadataError('unsupportedXmp')
  const chunks: Uint8Array[] = []
  let size = 0
  const inflater = new Unzlib((chunk) => {
    size += chunk.length
    if (size > METADATA_LIMITS.xmlBytes) throw new MetadataError('tooLarge')
    chunks.push(chunk)
  })
  for (let offset = 0; offset < stream.contents.length; offset += 1024) {
    inflater.push(stream.contents.subarray(offset, offset + 1024), offset + 1024 >= stream.contents.length)
  }
  const output = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.length }
  return output
}

function infoMetadata(document: PDFDocument): MetadataEntry[] {
  const info = resolvedDictionary(document, document.context.trailerInfo.Info)
  if (!info) return []
  return info.entries().map(([key, raw]) => {
    const value = document.context.lookup(raw)
    if (!(value instanceof PDFString || value instanceof PDFHexString || value instanceof PDFName
      || value instanceof PDFNumber || value instanceof PDFBool || value === PDFNull)) throw new MetadataError('invalidPdf')
    const name = key.decodeText()
    return {
      key: `info|${name}`,
      label: infoFields[name] ?? 'custom',
      name: infoFields[name] ? undefined : name,
      value: value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : value.toString(),
      source: 'PDF Info',
      removable: true,
    }
  })
}

function inspection(document: PDFDocument): InspectionResult {
  const metadata = validateMetadata([...infoMetadata(document), ...(xmp(document)?.properties.map(property => property.entry) ?? [])])
  const warnings: MetadataWarning[] = ['scope']
  if (metadata.some(entry => !entry.removable)) warnings.push('unknownProperties')
  if (document.context.enumerateIndirectObjects().some(([, object]) => {
    const dictionary = object instanceof PDFRawStream ? object.dict : object instanceof PDFDict ? object : undefined
    return dictionary !== undefined && dictionary !== document.catalog && dictionary.has(METADATA)
  })) warnings.push('embeddedMetadata')
  if (document.context.trailerInfo.ID) warnings.push('pdfIdentifiers')
  return { format: 'pdf', metadata, warnings }
}

export async function inspectPdf(bytes: Uint8Array): Promise<InspectionResult> {
  return inspection(await openMetadataPdf(bytes))
}

export async function cleanPdf(bytes: Uint8Array): Promise<Uint8Array> {
  const document = await openMetadataPdf(bytes)
  // Validate all metadata before making any change. High-level setters would write empty/default values.
  inspection(document)
  const packet = xmp(document)
  const infoReference = document.context.trailerInfo.Info
  document.context.trailerInfo.Info = undefined
  if (infoReference instanceof PDFRef) document.context.delete(infoReference)
  if (packet) {
    for (const { node, entry } of packet.properties) {
      if (!entry.removable) continue
      if (node.nodeType === 2) (node as Attr).ownerElement!.removeAttributeNode(node as Attr)
      else node.parentNode!.removeChild(node)
    }
    if (packet.properties.every(property => property.entry.removable)) {
      document.catalog.delete(METADATA)
      if (packet.reference instanceof PDFRef) document.context.delete(packet.reference)
    }
    else {
      const stream = document.context.stream(serializeMetadataXml(packet.document), { Type: 'Metadata', Subtype: 'XML' })
      if (packet.reference instanceof PDFRef) document.context.assign(packet.reference, stream)
      else document.catalog.set(METADATA, document.context.register(stream))
    }
  }
  return document.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false })
}

function objectSnapshot(document: PDFDocument): Map<string, { structure: string, contents?: Uint8Array }> {
  const excluded = new Set([
    document.context.trailerInfo.Info?.toString(),
    document.catalog.get(METADATA)?.toString(),
  ])
  return new Map(document.context.enumerateIndirectObjects().filter(([ref]) => !excluded.has(ref.toString())).map(([ref, object]) => {
    let structure: string
    if (object === document.catalog) {
      const catalog = document.catalog.clone()
      catalog.delete(METADATA)
      structure = catalog.toString()
    }
    else if (object instanceof PDFRawStream) {
      const dictionary = object.dict.clone()
      // Writers may replace an indirect Length with its actual byte count.
      dictionary.delete(PDFName.of('Length'))
      structure = dictionary.toString()
    }
    else structure = object.toString()
    return [ref.toString(), { structure, contents: object instanceof PDFRawStream ? object.contents : undefined }]
  }))
}

/** Compare all retained PDF objects, page geometry, resources, form fields and annotation references. */
export async function verifyPdfStructure(original: Uint8Array, output: Uint8Array): Promise<void> {
  const before = await openMetadataPdf(original)
  const after = await openMetadataPdf(output)
  if (before.getPageCount() !== after.getPageCount()) throw new MetadataError('verificationFailed')
  const geometries = (document: PDFDocument) => document.getPages().map(page => [page.getMediaBox(), page.getCropBox(), page.getBleedBox(), page.getTrimBox(), page.getArtBox(), page.getRotation()])
  if (JSON.stringify(geometries(before)) !== JSON.stringify(geometries(after))) throw new MetadataError('verificationFailed')
  const expected = objectSnapshot(before)
  const actual = objectSnapshot(after)
  if (expected.size !== actual.size) throw new MetadataError('verificationFailed')
  for (const [reference, value] of expected) {
    const candidate = actual.get(reference)
    if (!candidate || candidate.structure !== value.structure || candidate.contents?.length !== value.contents?.length
      || candidate.contents?.some((byte, index) => byte !== value.contents?.[index])) throw new MetadataError('verificationFailed')
  }
  // The document identifier is functional for some consumers and is deliberately preserved.
  if (before.context.trailerInfo.ID?.toString() !== after.context.trailerInfo.ID?.toString()) throw new MetadataError('verificationFailed')
  const retained = (document: PDFDocument) => xmp(document)?.properties.filter(property => !property.entry.removable)
    .map(property => [property.node.nodeName, property.node.toString()]) ?? []
  if (JSON.stringify(retained(before)) !== JSON.stringify(retained(after))) throw new MetadataError('verificationFailed')
}
