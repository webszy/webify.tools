import { ProcessingError, throwIfProcessingAborted } from '../errors'

export const QR_PNG_SIZE = 1024
const MAX_NUMERIC_LENGTH = 5596
const CAPACITY_ERROR = 'The amount of data is too big to be stored in a QR Code'
const options = {
  errorCorrectionLevel: 'M' as const,
  margin: 4,
  color: { dark: '#000000', light: '#FFFFFF' },
}

export async function renderQr(text: string, signal: AbortSignal): Promise<{ png: Blob, svg: Blob }> {
  if (import.meta.server) throw new ProcessingError('unsupported-format', 'canvasUnavailable')
  throwIfProcessingAborted(signal)
  if (text.length > MAX_NUMERIC_LENGTH) throw new ProcessingError('invalid-input', 'tooLong')
  if (/[\uD800-\uDFFF]/u.test(text)) throw new ProcessingError('invalid-input', 'invalidText')
  const QRCode = await import('qrcode')
  throwIfProcessingAborted(signal)

  const modules = document.createElement('canvas')
  const output = document.createElement('canvas')
  try {
    const context = output.getContext('2d', { alpha: false })
    if (!context || !modules.getContext('2d') || typeof output.toBlob !== 'function') {
      throw new ProcessingError('unsupported-format', 'canvasUnavailable')
    }
    await QRCode.toCanvas(modules, text, { ...options, scale: 1 })
    throwIfProcessingAborted(signal)

    const scale = Math.floor(QR_PNG_SIZE / modules.width)
    const square = modules.width * scale
    const inset = Math.floor((QR_PNG_SIZE - square) / 2)
    output.width = output.height = QR_PNG_SIZE
    context.fillStyle = options.color.light
    context.fillRect(0, 0, QR_PNG_SIZE, QR_PNG_SIZE)
    context.imageSmoothingEnabled = false
    context.drawImage(modules, inset, inset, square, square)

    const svg = await QRCode.toString(text, { ...options, width: QR_PNG_SIZE, type: 'svg' })
    throwIfProcessingAborted(signal)
    const png = await new Promise<Blob>((resolve, reject) => {
      output.toBlob((blob) => {
        if (blob?.type === 'image/png' && blob.size) resolve(blob)
        else reject(new ProcessingError('processing-failed'))
      }, 'image/png')
    })
    throwIfProcessingAborted(signal)
    return { png, svg: new Blob([svg], { type: 'image/svg+xml' }) }
  }
  catch (error) {
    if (error instanceof Error && error.message === CAPACITY_ERROR) {
      throw new ProcessingError('invalid-input', 'tooLong')
    }
    throw error
  }
  finally {
    output.width = output.height = modules.width = modules.height = 0
  }
}
