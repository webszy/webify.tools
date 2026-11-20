import { DOMParser, type Document, type Element } from '@xmldom/xmldom'
import { REDACTION_LIMITS, RedactionError } from '../validation'

export const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
export function parseXml(bytes: Uint8Array): Document {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|<xi:include/i.test(text)) throw new Error()
    let depth = 0, nodes = 0
    for (const match of text.matchAll(/<[^<>]*>/g)) {
      if (++nodes > REDACTION_LIMITS.xmlNodes) throw new Error()
      if (/^<\//.test(match[0])) depth--
      else if (!/^<[!?]/.test(match[0]) && !/\/>$/.test(match[0])) { if (++depth > REDACTION_LIMITS.xmlDepth) throw new Error() }
    }
    return new DOMParser({ onError: () => { throw new Error() } }).parseFromString(text, 'text/xml')
  }
  catch { throw new RedactionError('unsafeOffice') }
}

export function children(element: Element): Element[] {
  return Array.from(element.childNodes).filter(node => node.nodeType === 1) as Element[]
}
export function xmlEscape(text: string): string {
  // Reject characters XML 1.0 cannot represent instead of dropping them silently.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\uD800-\uDFFF\uFFFE\uFFFF]/u.test(text)) throw new RedactionError('unsafeOffice')
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}
