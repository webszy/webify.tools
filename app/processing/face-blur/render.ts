import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { compressedImageFilename, normalizeQuality } from '../image-compression/image'
import type { ImageCompressionMimeType } from '../image-compression/types'
import { normalizedToSourcePixels, regionPixelRect } from '../screenshot-redactor/geometry'
import { blurRgba } from '../screenshot-redactor/pixels'
import { type BlurStyle, type FaceArea, type FaceBlurImage, scaledSize } from './image'

export interface EffectSettings {
  style: BlurStyle
  strength: number
}

function blurPatch(context: CanvasRenderingContext2D, width: number, height: number, radius: number) {
  const pixels = context.getImageData(0, 0, width, height)
  // Filter premultiplied color so transparent pixels do not darken soft edges.
  for (let i = 0; i < pixels.data.length; i += 4) {
    const alpha = pixels.data[i + 3]! / 255
    for (let c = 0; c < 3; c++) pixels.data[i + c] = pixels.data[i + c]! * alpha
  }
  const blurred = blurRgba(pixels.data, width, height, radius)
  for (let i = 0; i < blurred.length; i += 4) {
    const alpha = blurred[i + 3]! / 255
    if (!alpha) continue
    for (let c = 0; c < 3; c++) blurred[i + c] = blurred[i + c]! / alpha
  }
  pixels.data.set(blurred)
  context.putImageData(pixels, 0, 0)
}

function applyEffect(
  context: CanvasRenderingContext2D, scratch: HTMLCanvasElement, source: FaceBlurImage,
  area: FaceArea, { style, strength }: EffectSettings,
) {
  const { width, height } = context.canvas
  const rect = regionPixelRect(area, width, height, source.width, source.height)
  if (!rect) return
  const { x, y, width: w, height: h } = rect
  if (style === 'solid') {
    context.fillStyle = '#000'
    context.fillRect(x, y, w, h)
    return
  }

  // The proxy sizes derive from source geometry so previews and downloads use the same effect scale.
  const original = normalizedToSourcePixels(area, source.width, source.height)!
  const amount = Math.min(100, Math.max(1, strength)) / 100
  const shorter = Math.min(original.width, original.height)
  const block = Math.max(2, Math.round(shorter * (0.025 + 0.24 * amount)))
  const size = style === 'pixelate'
    ? scaledSize(Math.ceil(original.width / block), Math.ceil(original.height / block), 256)
    : scaledSize(original.width, original.height, 256)
  if (scratch.width !== size.width || scratch.height !== size.height) {
    scratch.width = size.width
    scratch.height = size.height
  }
  const patch = scratch.getContext('2d', { willReadFrequently: true })
  if (!patch) throw new ProcessingError('processing-failed', 'canvas')
  patch.clearRect(0, 0, size.width, size.height)
  patch.imageSmoothingQuality = 'high'
  // Read from the working image so a later overlapping area cannot reintroduce original pixels.
  patch.drawImage(context.canvas, x, y, w, h, 0, 0, size.width, size.height)
  if (style === 'blur') {
    const radius = Math.max(1, Math.round(Math.min(size.width, size.height) * (0.025 + 0.27 * amount)))
    blurPatch(patch, size.width, size.height, radius)
  }
  context.clearRect(x, y, w, h)
  context.imageSmoothingEnabled = style === 'blur'
  context.drawImage(scratch, x, y, w, h)
  context.imageSmoothingEnabled = true
}

export function paintFaceBlur(
  canvas: HTMLCanvasElement, scratch: HTMLCanvasElement, source: FaceBlurImage,
  areas: readonly FaceArea[], settings: EffectSettings,
) {
  const context = canvas.getContext('2d')
  if (!context) throw new ProcessingError('processing-failed', 'canvas')
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(source.image, 0, 0, canvas.width, canvas.height)
  for (const area of areas) {
    if (area.selected) applyEffect(context, scratch, source, area, settings)
  }
  return context
}

export function faceBlurFilename(name: string, mimeType: ImageCompressionMimeType) {
  const clean = name.replace(/[\u202A-\u202E\u2066-\u2069]/gu, '')
  return compressedImageFilename(clean, mimeType).replace(/^(.*)-compressed\.(jpg|png|webp)$/, (_, base: string, ext: string) =>
    `${Array.from(base).slice(0, 56).join('')}-face-blurred.${ext}`)
}

export async function exportFaceBlur(
  source: FaceBlurImage, areas: readonly FaceArea[], settings: EffectSettings,
  mimeType: ImageCompressionMimeType, quality: number, signal: AbortSignal,
) {
  throwIfProcessingAborted(signal)
  const canvas = document.createElement('canvas')
  const scratch = document.createElement('canvas')
  try {
    canvas.width = source.width
    canvas.height = source.height
    const context = paintFaceBlur(canvas, scratch, source, areas, settings)
    if (mimeType === 'image/jpeg') {
      context.globalCompositeOperation = 'destination-over'
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
    }
    const blob = await new Promise<Blob>((resolve, reject) => {
      function finish(result?: Blob | null) {
        clearTimeout(timer)
        signal.removeEventListener('abort', cancel)
        if (result?.type === mimeType && result.size) resolve(result)
        else reject(new ProcessingError('processing-failed', result?.size ? 'format' : 'encode'))
      }
      const cancel = () => finish()
      const timer = setTimeout(cancel, 30_000)
      signal.addEventListener('abort', cancel, { once: true })
      try { canvas.toBlob(finish, mimeType, normalizeQuality(quality)) }
      catch { finish() }
    })
    throwIfProcessingAborted(signal)
    return blob
  }
  finally {
    canvas.width = canvas.height = 0
    scratch.width = scratch.height = 0
  }
}
