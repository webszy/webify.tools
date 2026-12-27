import { BLACK_WHITE_MAX_BYTES, inspectBlackAndWhiteFile } from '../black-and-white/image'
import { ProcessingError } from '../errors'
import { openCompressionImage } from '../image-compression/image'
import { imagePageLayout, type PageMargin, type PaperSize } from './geometry'
import { canvasContext, conversionError, encodeCanvas, IMAGE_BATCH_BYTES, IMAGE_BATCH_PIXELS, IMAGE_COUNT, OUTPUT_BYTES, PdfImageError, releaseCanvas, sourceStem, type ConversionFile } from './shared'

export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'
export const IMAGE_BYTES = BLACK_WHITE_MAX_BYTES

export interface ImageSource {
  file: File
  width: number
  height: number
  directJpeg: boolean
}

export async function prepareImage(file: File, pixelsRemaining: number, signal: AbortSignal): Promise<ImageSource & { thumbnail: Blob, mimeType: string }> {
  try {
    const header = await inspectBlackAndWhiteFile(file, signal)
    if (header.width * header.height > pixelsRemaining) throw new PdfImageError('batchLimit')
    const source = await openCompressionImage(file, signal)
    const canvas = document.createElement('canvas')
    try {
      let directJpeg = false
      if (header.mimeType === 'image/jpeg' && source.width === header.width && source.height === header.height) {
        // Even when dimensions match, EXIF can still mirror the image or rotate it 180°.
        try {
          const exifr = await import('exifr')
          const orientation = await (exifr.orientation ?? exifr.default.orientation)(file)
          directJpeg = orientation == null || orientation === 1
        }
        catch { /* Use the browser-decoded pixels if orientation cannot be read. */ }
      }
      signal.throwIfAborted()
      const scale = Math.min(1, 144 / Math.max(source.width, source.height))
      const context = canvasContext(canvas, Math.max(1, Math.round(source.width * scale)), Math.max(1, Math.round(source.height * scale)))
      context.drawImage(source.image, 0, 0, canvas.width, canvas.height)
      const thumbnail = await encodeCanvas(canvas, 'image/png', undefined, signal)
      return { file, mimeType: header.mimeType, width: source.width, height: source.height, directJpeg, thumbnail }
    }
    finally {
      releaseCanvas(canvas)
      source.dispose()
    }
  }
  catch (cause) {
    signal.throwIfAborted()
    if (cause instanceof ProcessingError && (cause.message === 'tooLarge' || cause.message === 'animated')) throw new PdfImageError(cause.message, { cause })
    throw new PdfImageError(conversionError(cause, 'invalidImage'), { cause })
  }
}

async function normalizedPng(file: File, signal: AbortSignal) {
  const source = await openCompressionImage(file, signal)
  const canvas = document.createElement('canvas')
  try {
    // The browser applies EXIF and converts colors during decode. Leave alpha intact.
    canvasContext(canvas, source.width, source.height).drawImage(source.image, 0, 0)
    return await encodeCanvas(canvas, 'image/png', undefined, signal)
  }
  finally {
    releaseCanvas(canvas)
    source.dispose()
  }
}

export async function convertImages(
  images: readonly ImageSource[], paper: PaperSize, margin: PageMargin, signal: AbortSignal,
  onPage: (done: number, total: number) => void,
): Promise<ConversionFile> {
  signal.throwIfAborted()
  if (!images.length) throw new PdfImageError('invalidImage')
  if (images.length > IMAGE_COUNT
    || images.reduce((sum, item) => sum + item.file.size, 0) > IMAGE_BATCH_BYTES
    || images.reduce((sum, item) => sum + item.width * item.height, 0) > IMAGE_BATCH_PIXELS) throw new PdfImageError('batchLimit')
  const { PDFDocument } = await import('pdf-lib').catch(cause => { throw new PdfImageError('unsupported', { cause }) })
  signal.throwIfAborted()
  const pdf = await PDFDocument.create()
  let intermediateBytes = 0
  for (const [index, source] of images.entries()) {
    signal.throwIfAborted()
    const data = source.directJpeg ? source.file : await normalizedPng(source.file, signal)
    intermediateBytes += data.size
    if (intermediateBytes > OUTPUT_BYTES) throw new PdfImageError('outputLimit')
    const bytes = await data.arrayBuffer()
    signal.throwIfAborted()
    const image = source.directJpeg ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes)
    const layout = imagePageLayout(image.width, image.height, paper, margin)
    pdf.addPage(layout.pageSize).drawImage(image, layout.drawing)
    onPage(index + 1, images.length)
    await new Promise(resolve => setTimeout(resolve, 0))
  }
  signal.throwIfAborted()
  const bytes = await pdf.save({ addDefaultPage: false })
  signal.throwIfAborted()
  if (bytes.length > OUTPUT_BYTES) throw new PdfImageError('outputLimit')
  const name = images.length === 1 ? sourceStem(images[0]!.file.name, 'image') : 'images'
  return { blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), name: `${name}.pdf` }
}
