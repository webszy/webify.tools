import { DOMParser, XMLSerializer, type Document, type Element } from '@xmldom/xmldom'
import { METADATA_LIMITS, MetadataError } from './types'

export function elements(parent: Element): Element[] {
  return Array.from(parent.childNodes).filter(node => node.nodeType === 1) as Element[]
}

function decodeXml(bytes: Uint8Array): string {
  let encoding = 'utf-8'
  if (bytes[0] === 0xff && bytes[1] === 0xfe || bytes[0] === 0x3c && bytes[1] === 0) encoding = 'utf-16le'
  if (bytes[0] === 0xfe && bytes[1] === 0xff || bytes[0] === 0 && bytes[1] === 0x3c) encoding = 'utf-16be'
  const text = new TextDecoder(encoding, { fatal: true }).decode(bytes)
  const declared = text.match(/^\s*<\?xml\b[^?]*\bencoding\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase()
  if (declared && !['utf-8', 'utf8', 'utf-16', 'utf-16le', 'utf-16be'].includes(declared)) throw new MetadataError('unsafeXml')
  if (declared && (declared.startsWith('utf-16') !== encoding.startsWith('utf-16')
    || ['utf-16le', 'utf-16be'].includes(declared) && declared !== encoding)) throw new MetadataError('unsafeXml')
  return text
}

/** Bound nesting before calling the DOM parser, including quoted attributes and CDATA. */
function preflightXml(text: string) {
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text)) throw new MetadataError('unsafeXml')
  let offset = 0
  let depth = 0
  let nodes = 0
  while ((offset = text.indexOf('<', offset)) !== -1) {
    if (++nodes > METADATA_LIMITS.xmlNodes) throw new MetadataError('tooLarge')
    const terminator = text.startsWith('<!--', offset) ? '-->' : text.startsWith('<![CDATA[', offset) ? ']]>' : text.startsWith('<?', offset) ? '?>' : ''
    if (terminator) {
      const end = text.indexOf(terminator, offset + 2)
      if (end < 0) throw new MetadataError('unsafeXml')
      offset = end + terminator.length
      continue
    }
    let quote = ''
    let end = offset + 1
    for (; end < text.length; end++) {
      const character = text[end]!
      if (quote) {
        if (character === quote) quote = ''
      }
      else if (character === '"' || character === "'") quote = character
      else if (character === '>') break
    }
    if (end === text.length) throw new MetadataError('unsafeXml')
    if (text[offset + 1] === '/') depth--
    else if (text[end - 1] !== '/') depth++
    if (depth < 0) throw new MetadataError('unsafeXml')
    if (depth > METADATA_LIMITS.xmlDepth) throw new MetadataError('tooLarge')
    offset = end + 1
  }
  if (depth !== 0) throw new MetadataError('unsafeXml')
}

/** xmldom performs no fetching. DTDs/entities and oversized structures are rejected first. */
export function parseMetadataXml(bytes: Uint8Array): Document {
  if (bytes.length > METADATA_LIMITS.xmlBytes) throw new MetadataError('tooLarge')
  try {
    const text = decodeXml(bytes)
    preflightXml(text)
    const document = new DOMParser({ onError: () => { throw new MetadataError('unsafeXml') } }).parseFromString(text, 'application/xml')
    if (!document.documentElement || document.doctype) throw new MetadataError('unsafeXml')
    let nodes = 0
    const stack = [document.documentElement]
    while (stack.length) {
      const node = stack.pop()!
      nodes += node.childNodes.length + node.attributes.length + 1
      if (nodes > METADATA_LIMITS.xmlNodes || node.namespaceURI === 'http://www.w3.org/2001/XInclude') throw new MetadataError('unsafeXml')
      stack.push(...elements(node))
    }
    return document
  }
  catch (cause) {
    if (cause instanceof MetadataError) throw cause
    throw new MetadataError('unsafeXml')
  }
}

export function serializeMetadataXml(document: Document): Uint8Array {
  // Re-encoding also updates UTF-16 declarations before the output is independently parsed.
  const text = new XMLSerializer().serializeToString(document).replace(/(<\?xml\b[^?]*\bencoding\s*=\s*)["'][^"']+["']/i, '$1"UTF-8"')
  const bytes = new TextEncoder().encode(text)
  parseMetadataXml(bytes)
  return bytes
}
