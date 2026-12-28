import { detectImageFormat, openCompressionImage } from '../image-compression/image'
import { inspectPng } from '../png/inspect'
import {
  assertFaviconDimensions, FAVICON_MAX_BYTES, FAVICON_MAX_SVG_BYTES, FaviconError,
} from './model'

export interface FaviconSource {
  image: HTMLImageElement
  file: File
  mimeType: string
  width: number
  height: number
  transparency: boolean | null
  svg: Element | null
  dispose: () => void
}

function invalid(): never {
  throw new FaviconError('invalid')
}

function jpegDimensions(bytes: Uint8Array, view: DataView) {
  let end = bytes.length
  while (end > 2 && bytes[end - 1] === 0) end--
  if (bytes[end - 2] !== 0xff || bytes[end - 1] !== 0xd9) invalid()
  let width = 0
  let height = 0
  for (let offset = 2; offset < end;) {
    if (bytes[offset++] !== 0xff) invalid()
    while (bytes[offset] === 0xff) offset++
    const marker = bytes[offset++]
    if (!marker || marker === 0xd9 || offset + 2 > end) invalid()
    if (marker === 1) continue
    const length = view.getUint16(offset)
    if (length < 2 || offset + length >= end) invalid()
    if (marker === 0xda) {
      if (!width || !height || length < 6) invalid()
      return { width, height }
    }
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (width || length < 8) invalid()
      height = view.getUint16(offset + 3)
      width = view.getUint16(offset + 5)
      assertFaviconDimensions(width, height)
    }
    offset += length
  }
  return invalid()
}

function webpDimensions(bytes: Uint8Array, view: DataView) {
  if (bytes.length < 26 || view.getUint32(4, true) + 8 !== bytes.length) invalid()
  let extended: { width: number, height: number } | undefined
  let frame: { width: number, height: number } | undefined
  for (let offset = 12; offset < bytes.length;) {
    if (offset + 8 > bytes.length) invalid()
    const kind = String.fromCharCode(...bytes.subarray(offset, offset + 4))
    const length = view.getUint32(offset + 4, true)
    const start = offset + 8
    const next = start + length + (length % 2)
    if (next > bytes.length) invalid()
    if (kind === 'ANIM' || kind === 'ANMF') throw new FaviconError('animated')
    if (kind === 'VP8X') {
      if (offset !== 12 || length !== 10) invalid()
      if (bytes[start]! & 2) throw new FaviconError('animated')
      extended = {
        width: 1 + (view.getUint32(start + 4, true) & 0xffffff),
        height: 1 + (view.getUint32(start + 6, true) >>> 8),
      }
      assertFaviconDimensions(extended.width, extended.height)
    }
    if (kind === 'VP8 ' || kind === 'VP8L') {
      if (frame) invalid()
      if (kind === 'VP8 ') {
        if (length < 10 || bytes[start]! & 1 || bytes[start + 3] !== 0x9d || view.getUint16(start + 4) !== 0x012a) invalid()
        frame = { width: view.getUint16(start + 6, true) & 0x3fff, height: view.getUint16(start + 8, true) & 0x3fff }
      }
      else {
        if (length < 5 || bytes[start] !== 0x2f) invalid()
        const bits = view.getUint32(start + 1, true)
        frame = { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
      }
      assertFaviconDimensions(frame.width, frame.height)
    }
    offset = next
  }
  if (!frame || (extended && (frame.width !== extended.width || frame.height !== extended.height))) invalid()
  return frame
}

function validateRaster(bytes: Uint8Array, type: NonNullable<ReturnType<typeof detectImageFormat>>) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (type === 'image/png') {
    if (bytes.length < 33) invalid()
    assertFaviconDimensions(view.getUint32(16), view.getUint32(20))
    if (inspectPng(bytes).isAnimated) throw new FaviconError('animated')
  }
  else if (type === 'image/jpeg') jpegDimensions(bytes, view)
  else webpDimensions(bytes, view)
}

function sampleTransparency(source: Awaited<ReturnType<typeof openCompressionImage>>): boolean | null {
  const scale = Math.min(1, 256 / Math.max(source.width, source.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(source.width * scale))
  canvas.height = Math.max(1, Math.round(source.height * scale))
  try {
    const drawing = canvas.getContext('2d', { willReadFrequently: true })
    if (!drawing) return null
    drawing.drawImage(source.image, 0, 0, canvas.width, canvas.height)
    return drawing.getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 === 3 && value < 255)
  }
  catch { return null }
  finally { canvas.width = canvas.height = 0 }
}

export async function openFaviconSource(file: File, signal: AbortSignal): Promise<FaviconSource> {
  signal.throwIfAborted()
  if (file.size > FAVICON_MAX_BYTES) throw new FaviconError('size')
  if (!file.size) invalid()
  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  signal.throwIfAborted()
  const type = detectImageFormat(header)
  let safeFile: File
  let svg: Element | null = null
  if (type) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    signal.throwIfAborted()
    validateRaster(bytes, type)
    safeFile = new File([file], 'source', { type })
  }
  else {
    if (file.type !== 'image/svg+xml' && !/\.svg$/i.test(file.name)) invalid()
    if (file.size > FAVICON_MAX_SVG_BYTES) throw new FaviconError('svgSize')
    const { cleanFaviconSvg } = await import('./svg')
    signal.throwIfAborted()
    const bytes = await file.arrayBuffer()
    signal.throwIfAborted()
    try { svg = cleanFaviconSvg(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) }
    catch (cause) { throw cause instanceof FaviconError ? cause : new FaviconError('svg') }
    safeFile = new File([new XMLSerializer().serializeToString(svg)], 'source.svg', { type: 'image/svg+xml' })
  }
  signal.throwIfAborted()
  const source = await openCompressionImage(safeFile, signal)
  try {
    assertFaviconDimensions(source.width, source.height)
    signal.throwIfAborted()
    const transparency = type === 'image/jpeg' ? false : sampleTransparency(source)
    return { ...source, file, mimeType: safeFile.type, svg, transparency }
  }
  catch (cause) {
    source.dispose()
    throw cause
  }
}
