import { assertTextLimit, RedactionError } from '../validation'

export interface EncodedText { text: string, encoding: 'utf-8' | 'utf-16le' | 'utf-16be', bom: boolean }
export function decodeText(bytes: Uint8Array): EncodedText {
  let encoding: EncodedText['encoding'] = 'utf-8', offset = 0
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) offset = 3
  else if (bytes[0] === 0xff && bytes[1] === 0xfe) { encoding = 'utf-16le'; offset = 2 }
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) { encoding = 'utf-16be'; offset = 2 }
  else if (bytes.length >= 4 && bytes.length % 2 === 0) {
    const sample = bytes.subarray(0, 256)
    let even = 0, odd = 0
    for (let i = 0; i < sample.length; i++) if (sample[i] === 0) { if (i % 2) odd++; else even++ }
    if (odd > sample.length / 4 && even === 0) encoding = 'utf-16le'
    if (even > sample.length / 4 && odd === 0) encoding = 'utf-16be'
  }
  try {
    if (encoding !== 'utf-8' && (bytes.length - offset) % 2) throw new Error()
    const text = new TextDecoder(encoding, { fatal: true, ignoreBOM: true }).decode(bytes.subarray(offset))
    // Plain-text extensions must not be used to decode binary containers.
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u0008\u000b\u000e-\u001f]/.test(text)) throw new Error()
    assertTextLimit(text)
    return { text, encoding, bom: offset > 0 }
  }
  catch (cause) { if (cause instanceof RedactionError) throw cause; throw new RedactionError('encoding') }
}

export function encodeText(text: string, source: Pick<EncodedText, 'encoding' | 'bom'>): Uint8Array {
  if (source.encoding === 'utf-8') {
    const body = new TextEncoder().encode(text)
    if (!source.bom) return body
    const result = new Uint8Array(body.length + 3)
    result.set([0xef, 0xbb, 0xbf]); result.set(body, 3)
    return result
  }
  const offset = source.bom ? 2 : 0
  const bytes = new Uint8Array(text.length * 2 + offset), view = new DataView(bytes.buffer)
  const little = source.encoding === 'utf-16le'
  if (source.bom) bytes.set(little ? [0xff, 0xfe] : [0xfe, 0xff])
  for (let i = 0; i < text.length; i++) view.setUint16(offset + i * 2, text.charCodeAt(i), little)
  return bytes
}
