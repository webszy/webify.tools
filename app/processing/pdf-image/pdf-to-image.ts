import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import type { DocumentInitParameters } from 'pdfjs-dist/types/src/display/api'
import { createZipArchive, type ZipEntry } from '../../utils/zip'
import { hasPdfSignature } from '../pdf/info'
import { loadPdfjs, securePdfParams } from '../pdf/loader'
import { PDF_DPI, rasterScale, type PdfResolution } from './geometry'
import { canvasContext, conversionError, encodeCanvas, OUTPUT_BYTES, PDF_BYTES, PDF_PAGES, PdfImageError, releaseCanvas, sourceStem, type ConversionFile } from './shared'

export type RasterFormat = 'png' | 'jpg'

interface PdfImageOptions {
  pages: readonly number[]
  resolution: PdfResolution
  format: RasterFormat
  quality: number
}

async function withPdf<T>(file: File, signal: AbortSignal, use: (pdf: PDFDocumentProxy, signal: AbortSignal) => Promise<T>): Promise<T> {
  signal.throwIfAborted()
  if (file.size > PDF_BYTES) throw new PdfImageError('tooLarge')
  if (!hasPdfSignature(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))) throw new PdfImageError('invalidPdf')
  const bytes = new Uint8Array(await file.arrayBuffer())
  signal.throwIfAborted()
  const pdfjs = await loadPdfjs().catch(cause => { throw new PdfImageError('unsupported', { cause }) })
  signal.throwIfAborted()
  const task = pdfjs.getDocument({
    ...securePdfParams(bytes) as DocumentInitParameters,
    maxImageSize: 32_000_000,
    stopAtErrors: true,
  })
  const session = new AbortController()
  const cancel = () => session.abort(signal.reason)
  signal.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(() => session.abort(new PdfImageError('timeout')), 30_000)
  let rejectOnStop: (() => void) | undefined
  const stopped = new Promise<never>((_, reject) => {
    rejectOnStop = () => reject(session.signal.reason)
    session.signal.addEventListener('abort', rejectOnStop, { once: true })
  })
  let opened = false
  try {
    const pdf = await Promise.race([task.promise, stopped])
    opened = true
    if (await Promise.race([pdf.getPermissions(), stopped]) !== null) throw new PdfImageError('password')
    clearTimeout(timer)
    if (!pdf.numPages) throw new PdfImageError('invalidPdf')
    if (pdf.numPages > PDF_PAGES) throw new PdfImageError('tooManyPages')
    return await Promise.race([use(pdf, session.signal), stopped])
  }
  catch (cause) {
    signal.throwIfAborted()
    if (cause instanceof Error && cause.name === 'PasswordException') throw new PdfImageError('password', { cause })
    throw new PdfImageError(conversionError(cause, opened ? 'failed' : 'invalidPdf'), { cause })
  }
  finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
    if (rejectOnStop) session.signal.removeEventListener('abort', rejectOnStop)
    await task.destroy().catch(() => {})
  }
}

async function rasterPage(page: PDFPageProxy, scale: number, format: RasterFormat, quality: number, signal: AbortSignal) {
  signal.throwIfAborted()
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  try {
    const context = canvasContext(canvas, Math.max(1, Math.floor(viewport.width)), Math.max(1, Math.floor(viewport.height)))
    const render = page.render({
      canvas,
      canvasContext: context,
      viewport,
      background: format === 'jpg' ? '#ffffff' : 'rgba(0,0,0,0)',
    })
    const cancel = () => render.cancel()
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; cancel() }, 45_000)
    signal.addEventListener('abort', cancel, { once: true })
    try { await render.promise }
    catch (cause) {
      if (timedOut) throw new PdfImageError('timeout', { cause })
      throw cause
    }
    finally {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
    }
    return await encodeCanvas(canvas, format === 'png' ? 'image/png' : 'image/jpeg', quality, signal)
  }
  finally {
    releaseCanvas(canvas)
    page.cleanup()
  }
}

export async function createPdfThumbnails(
  file: File, signal: AbortSignal, onPage: (page: number, total: number, thumbnail: Blob) => void,
) {
  await withPdf(file, signal, async (pdf, session) => {
    for (let number = 1; number <= pdf.numPages; number++) {
      session.throwIfAborted()
      const page = await pdf.getPage(number)
      const { width, height } = page.getViewport({ scale: 1 })
      const blob = await rasterPage(page, Math.min(1, 210 / Math.max(width, height)), 'jpg', 0.73, session)
      session.throwIfAborted()
      onPage(number, pdf.numPages, blob)
    }
  })
}

export async function convertPdfPages(
  file: File, options: PdfImageOptions, signal: AbortSignal, onPage: (done: number, total: number) => void,
): Promise<ConversionFile> {
  const { pages, quality, resolution, format } = options
  const numbers = [...new Set(pages)].sort((a, b) => a - b)
  const stem = sourceStem(file.name, 'document')
  const { entries, reduced } = await withPdf(file, signal, async (pdf, session) => {
    if (!numbers.length || numbers.some(number => !Number.isInteger(number) || number < 1 || number > pdf.numPages)) {
      throw new PdfImageError('invalidPdf')
    }
    const entries: ZipEntry[] = []
    let bytes = 0
    let reduced = 0
    const digits = Math.max(3, String(pdf.numPages).length)
    for (const number of numbers) {
      session.throwIfAborted()
      const page = await pdf.getPage(number)
      const { width, height } = page.getViewport({ scale: 1 })
      const sizing = rasterScale(width, height, PDF_DPI[resolution])
      const blob = await rasterPage(page, sizing.scale, format, quality / 100, session)
      bytes += blob.size
      if (bytes > OUTPUT_BYTES) throw new PdfImageError('outputLimit')
      if (sizing.reduced) reduced++
      entries.push({ name: `${stem}-page-${String(number).padStart(digits, '0')}.${format}`, blob })
      onPage(entries.length, numbers.length)
    }
    return { entries, reduced }
  })

  if (entries.length === 1) return { ...entries[0]!, reduced }
  return { name: `${stem}-images.zip`, blob: await createZipArchive(entries, signal), reduced }
}
