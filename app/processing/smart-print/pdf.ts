import type { PDFDocument, PDFImage } from 'pdf-lib'
import type { PrintLayoutItem, PrintLayoutResult } from '../../utils/print-layout'
import type { ProcessorContext } from '../types'
import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { assertImageSize, BLACK_WHITE_MAX_BYTES, inspectBlackAndWhiteFile } from '../black-and-white/image'
import { imageCompressionError, openCompressionImage } from '../image-compression/image'

export interface PrintPdfImage {
  id: string
  file: File
  /** Decoded, EXIF-normalized source dimensions, before user rotation. */
  widthPx: number
  heightPx: number
}

export interface PrintPdfInput {
  layout: PrintLayoutResult
  images: readonly PrintPdfImage[]
}

const mmToPt = (mm: number) => mm * 72 / 25.4
const invalidLayout = () => new ProcessingError('invalid-input', 'pdfInvalidLayout')

function validateInput({ layout, images }: PrintPdfInput) {
  if (!layout?.pages?.length) throw new ProcessingError('invalid-input', 'pdfEmpty')
  if (images.length > 20 || layout.pages.length > 20) throw invalidLayout()
  const sources = new Map<string, PrintPdfImage>()
  for (const image of images) {
    if (!image.id?.trim() || sources.has(image.id)) throw invalidLayout()
    assertImageSize(image.widthPx, image.heightPx)
    if (!(image.file instanceof Blob) || !image.file.size) throw new ProcessingError('invalid-input', 'pdfInvalidImage')
    if (image.file.size > BLACK_WHITE_MAX_BYTES) throw new ProcessingError('processing-failed', 'pdfTooLarge')
    sources.set(image.id, image)
  }
  for (const page of layout.pages) {
    if (![page.widthMm, page.heightMm].every(value => Number.isFinite(value) && value > 0) || !page.items.length) throw invalidLayout()
    for (const item of page.items) {
      if (![item.xMm, item.yMm, item.widthMm, item.heightMm].every(Number.isFinite)
        || item.xMm < 0 || item.yMm < 0 || item.widthMm <= 0 || item.heightMm <= 0
        || item.xMm + item.widthMm > page.widthMm + 1e-7 || item.yMm + item.heightMm > page.heightMm + 1e-7
        || ![0, 90, 180, 270].includes(item.rotation)) throw invalidLayout()
      if (!sources.has(item.imageId)) throw new ProcessingError('invalid-input', 'pdfMissingImage')
    }
  }
  return sources
}

/** Draw origin is the original image's lower-left corner, not its final box. */
function drawGeometry(item: PrintLayoutItem, pageHeightMm: number) {
  const left = mmToPt(item.xMm)
  const bottom = mmToPt(pageHeightMm - item.yMm - item.heightMm)
  const boxWidth = mmToPt(item.widthMm), boxHeight = mmToPt(item.heightMm)
  const quarterTurn = item.rotation === 90 || item.rotation === 270
  return {
    x: left + (item.rotation === 180 || item.rotation === 270 ? boxWidth : 0),
    y: bottom + (item.rotation === 90 || item.rotation === 180 ? boxHeight : 0),
    width: quarterTurn ? boxHeight : boxWidth,
    height: quarterTurn ? boxWidth : boxHeight,
  }
}

async function encodePng(canvas: HTMLCanvasElement, signal?: AbortSignal): Promise<Blob> {
  throwIfProcessingAborted(signal)
  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (blob?: Blob | null, cause?: unknown) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', aborted)
      if (cause) reject(cause)
      else if (!blob?.size || blob.type !== 'image/png') reject(new ProcessingError('processing-failed', 'pdfFailed'))
      else resolve(blob)
    }
    const aborted = () => finish(null, new ProcessingError('cancelled'))
    const timer = setTimeout(() => finish(null, new ProcessingError('processing-failed', 'pdfTooLarge')), 30_000)
    signal?.addEventListener('abort', aborted, { once: true })
    try { canvas.toBlob(blob => finish(blob), 'image/png') }
    catch (cause) { finish(null, cause) }
  })
}

/** Full-resolution, lossless conversion; the browser applies EXIF exactly once. */
async function normalizedPng(source: PrintPdfImage, signal?: AbortSignal) {
  const decoded = await openCompressionImage(source.file, signal)
  let canvas: HTMLCanvasElement | undefined
  try {
    if (decoded.width !== source.widthPx || decoded.height !== source.heightPx) throw new ProcessingError('invalid-input', 'pdfInvalidImage')
    assertImageSize(decoded.width, decoded.height)
    canvas = document.createElement('canvas')
    canvas.width = decoded.width; canvas.height = decoded.height
    const drawing = canvas.getContext('2d')
    if (!drawing) throw new ProcessingError('processing-failed', 'pdfTooLarge')
    drawing.drawImage(decoded.image, 0, 0)
    const blob = await encodePng(canvas, signal)
    throwIfProcessingAborted(signal)
    return new Uint8Array(await blob.arrayBuffer())
  }
  finally {
    decoded.dispose()
    if (canvas) { canvas.width = 0; canvas.height = 0 }
  }
}

/** pdf-lib drops PNG color metadata and embeds JPEGs as DeviceRGB/Gray/CMYK.
 * Let the same browser decoder as the preview convert these sources to sRGB.
 * Ordinary RGB/gray images keep the direct embedding path.
 */
function needsColorConversion(bytes: Uint8Array, mimeType: string): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (mimeType === 'image/png') {
    for (let offset = 8; offset + 12 <= bytes.length;) {
      const length = view.getUint32(offset)
      if (length > bytes.length - offset - 12) return true
      const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8))
      if (['iCCP', 'gAMA', 'cHRM', 'cICP', 'mDCv', 'cLLi'].includes(type)) return true
      if (type === 'IEND') break
      offset += length + 12
    }
  }
  else if (mimeType === 'image/jpeg') {
    let offset = 2
    while (offset < bytes.length) {
      if (bytes[offset++] !== 0xff) return true
      while (bytes[offset] === 0xff) offset++
      const marker = bytes[offset++]
      if (marker === undefined || marker === 0xda || marker === 0xd9) break
      if (marker === 1 || marker >= 0xd0 && marker <= 0xd7) continue
      if (offset + 2 > bytes.length) return true
      const length = view.getUint16(offset)
      if (length < 2 || length > bytes.length - offset) return true
      if (marker === 0xe2 && length >= 14
        && String.fromCharCode(...bytes.subarray(offset + 2, offset + 14)) === 'ICC_PROFILE\0') return true
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        if (length < 8 || ![1, 3].includes(bytes[offset + 7]!)) return true
      }
      offset += length
    }
  }
  return false
}

async function embedSource(document: PDFDocument, source: PrintPdfImage, signal?: AbortSignal): Promise<PDFImage> {
  // Reuse the same byte/format/pixel bounds as selection, before any Canvas allocation.
  const { mimeType } = await inspectBlackAndWhiteFile(source.file, signal)
  const bytes = new Uint8Array(await source.file.arrayBuffer())
  throwIfProcessingAborted(signal)
  let normalize = mimeType === 'image/webp' || needsColorConversion(bytes, mimeType)
  if (!normalize) {
    try {
      const module = await import('exifr')
      const orientation = await (module.orientation ?? module.default.orientation)(bytes)
      normalize = orientation !== undefined && orientation !== 1
    }
    catch {
      // Unreadable orientation metadata must not silently produce a different direction.
      normalize = true
    }
  }
  throwIfProcessingAborted(signal)
  const image = normalize
    ? await document.embedPng(await normalizedPng(source, signal))
    : mimeType === 'image/jpeg' ? await document.embedJpg(bytes) : await document.embedPng(bytes)
  if (image.width !== source.widthPx || image.height !== source.heightPx) throw new ProcessingError('invalid-input', 'pdfInvalidImage')
  return image
}

/** Render the supplied pages verbatim. No layout calculation, DOM capture or resampling for user rotation. */
export async function generatePrintPdf(input: PrintPdfInput, context: Pick<ProcessorContext, 'signal'> = {}): Promise<Blob> {
  const { signal } = context
  try {
    throwIfProcessingAborted(signal)
    const sources = validateInput(input)
    const { PDFDocument, degrees, PrintScaling } = await import('pdf-lib')
    throwIfProcessingAborted(signal)
    const document = await PDFDocument.create()
    document.setTitle('Smart Print A4')
    document.setCreator('Webify.tools')
    // Explicit 100% is the initial viewer preference, not a printer capability claim.
    document.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None)
    const embedded = new Map<File, PDFImage>()
    for (const layoutPage of input.layout.pages) {
      throwIfProcessingAborted(signal)
      const page = document.addPage([mmToPt(layoutPage.widthMm), mmToPt(layoutPage.heightMm)])
      for (const item of layoutPage.items) {
        const source = sources.get(item.imageId)!
        let image = embedded.get(source.file)
        if (!image) {
          image = await embedSource(document, source, signal)
          embedded.set(source.file, image)
        }
        if (image.width !== source.widthPx || image.height !== source.heightPx) throw new ProcessingError('invalid-input', 'pdfInvalidImage')
        throwIfProcessingAborted(signal)
        page.drawImage(image, { ...drawGeometry(item, layoutPage.heightMm), rotate: degrees(-item.rotation) })
        // Let loading/cancel/navigation paint between images; never accumulate Canvas copies.
        await new Promise(resolve => setTimeout(resolve, 0))
      }
    }
    throwIfProcessingAborted(signal)
    const bytes = await document.save({ addDefaultPage: false })
    throwIfProcessingAborted(signal)
    return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' })
  }
  catch (cause) {
    throwIfProcessingAborted(signal)
    if (cause instanceof ProcessingError && (cause.code === 'cancelled' || cause.message.startsWith('pdf'))) throw cause
    const error = imageCompressionError(cause)
    if (/too large|tooLarge/i.test(error.message) || cause instanceof ProcessingError && cause.message === 'tooLarge') throw new ProcessingError('processing-failed', 'pdfTooLarge')
    if (cause instanceof ProcessingError && ['invalid-input', 'unsupported-format'].includes(cause.code)) throw new ProcessingError('invalid-input', 'pdfInvalidImage')
    throw new ProcessingError('processing-failed', 'pdfFailed')
  }
}
