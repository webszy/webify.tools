export const MIB = 1024 * 1024
export const PDF_BYTES = 50 * MIB
export const PDF_PAGES = 100
export const IMAGE_COUNT = 20
export const IMAGE_BATCH_BYTES = 80 * MIB
export const IMAGE_BATCH_PIXELS = 40_000_000
export const OUTPUT_BYTES = 128 * MIB

type ErrorCode = 'invalidPdf' | 'password' | 'tooManyPages' | 'invalidImage' | 'animated'
  | 'tooLarge' | 'batchLimit' | 'outputLimit' | 'unsupported' | 'timeout' | 'failed'

export class PdfImageError extends Error {
  constructor(readonly code: ErrorCode, options?: ErrorOptions) {
    super(code, options)
  }
}

export function conversionError(cause: unknown, fallback: ErrorCode = 'failed'): ErrorCode {
  if (cause instanceof PdfImageError) return cause.code
  if (cause instanceof Error && /RangeError|QuotaExceededError|out of memory|allocation|maximum allowed size|canvas.*size/i.test(`${cause.name} ${cause.message}`)) return 'tooLarge'
  return fallback
}

export interface ConversionFile {
  blob: Blob
  name: string
  reduced?: number
}

export function sourceStem(name: string, fallback: string): string {
  const normalized = Array.from(name, (character) => {
    const code = character.charCodeAt(0)
    return code < 32 || code === 127 ? '_' : character
  }).join('')
  const stem = normalized.replace(/\.[^.]+$/, '').replace(/[<>:"/\\|?*]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '')
  return Array.from(stem).slice(0, 120).join('') || fallback
}

export function canvasContext(canvas: HTMLCanvasElement, width: number, height: number) {
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new PdfImageError('unsupported')
  return context
}

export function encodeCanvas(canvas: HTMLCanvasElement, mime: 'image/png' | 'image/jpeg', quality: number | undefined, signal: AbortSignal): Promise<Blob> {
  signal.throwIfAborted()
  if (typeof canvas.toBlob !== 'function') throw new PdfImageError('unsupported')

  return new Promise((resolve, reject) => {
    let settled = false
    const finish = () => {
      settled = true
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
    }
    const abort = () => { finish(); reject(signal.reason) }
    const timer = setTimeout(() => { finish(); reject(new PdfImageError('timeout')) }, 30_000)
    signal.addEventListener('abort', abort, { once: true })

    try {
      canvas.toBlob((blob) => {
        if (settled) return
        finish()
        if (!blob?.size) reject(new PdfImageError('tooLarge'))
        else if (blob.type !== mime) reject(new PdfImageError('unsupported'))
        else resolve(blob)
      }, mime, quality)
    }
    catch (cause) {
      finish()
      reject(cause)
    }
  })
}

export function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0
  canvas.height = 0
}
