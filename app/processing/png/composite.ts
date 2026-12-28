import { PngError } from './errors'
import { PNG_MAX_DIMENSION, PNG_MAX_PIXELS } from './limits'
import type { RgbImageData } from './types'

export interface CompositeOptions {
  backgroundColor: string
}

/** Accept only an opaque #RRGGBB color. Alpha hex and named colors are rejected. */
export function parseOpaqueHex(value: string): string | undefined {
  const trimmed = value.trim()
  const hex = trimmed.startsWith('#') ? trimmed : `#${trimmed}`
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return
  return hex.toUpperCase()
}

/** The icon editor also accepts shorthand. The compositor still requires six digits. */
export function normalizeOpaqueHex(value: string) {
  const trimmed = value.trim()
  if (!/^#?[0-9a-fA-F]{3}$/.test(trimmed)) return parseOpaqueHex(trimmed)
  const [red, green, blue] = trimmed.slice(-3)
  return `#${red}${red}${green}${green}${blue}${blue}`.toUpperCase()
}

function sourceSize(image: CanvasImageSource) {
  if (typeof HTMLImageElement !== 'undefined' && image instanceof HTMLImageElement) {
    return { width: image.naturalWidth, height: image.naturalHeight }
  }
  if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) return { width: image.width, height: image.height }
  if (typeof HTMLCanvasElement !== 'undefined' && image instanceof HTMLCanvasElement) return { width: image.width, height: image.height }
  if (typeof OffscreenCanvas !== 'undefined' && image instanceof OffscreenCanvas) return { width: image.width, height: image.height }
  if (typeof HTMLVideoElement !== 'undefined' && image instanceof HTMLVideoElement) return { width: image.videoWidth, height: image.videoHeight }
  throw new PngError('composite-failed', 'This image source cannot be measured.')
}

function assertSourceSize(width: number, height: number) {
  if (!width || !height) throw new PngError('bad-dimensions', 'The decoded image has no pixels.')
  if (width > PNG_MAX_DIMENSION || height > PNG_MAX_DIMENSION || width * height > PNG_MAX_PIXELS) {
    throw new PngError('too-large', 'This image is too large to composite in the browser.')
  }
}

function drawingContext(width: number, height: number) {
  if (typeof document === 'undefined') throw new PngError('browser-only', 'Canvas compositing runs in the browser.')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true })
    ?? canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new PngError('composite-failed', 'Unable to composite this image.')
  return { canvas, context }
}

function release(canvas: HTMLCanvasElement) {
  canvas.width = 0
  canvas.height = 0
}

/** Drop the alpha byte after the browser has composited it. This does not blend again. */
export function rgbaToRgb(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Uint8Array {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new PngError('invalid-rgb', 'RGB width and height must be positive integers.')
  }
  if (rgba.length !== width * height * 4) throw new PngError('invalid-rgb', 'RGBA data length does not match the image size.')
  const rgb = new Uint8Array(width * height * 3)
  for (let index = 0, target = 0; index < rgba.length; index += 4, target += 3) {
    rgb[target] = rgba[index]!
    rgb[target + 1] = rgba[index + 1]!
    rgb[target + 2] = rgba[index + 2]!
  }
  return rgb
}

export function measureSourceAlpha(image: CanvasImageSource): boolean {
  const { width, height } = sourceSize(image)
  assertSourceSize(width, height)
  const { canvas, context } = drawingContext(width, height)
  try {
    context.clearRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    const pixels = context.getImageData(0, 0, width, height).data
    for (let index = 3; index < pixels.length; index += 4) {
      if (pixels[index] !== 255) return true
    }
    return false
  }
  finally {
    release(canvas)
  }
}

/**
 * Fill the original pixel size with an opaque color, draw the image with the
 * browser's source-over composite, then keep only RGB.
 */
export function compositeToRgb(image: CanvasImageSource, options: CompositeOptions): RgbImageData {
  const color = parseOpaqueHex(options.backgroundColor)
  if (!color) throw new PngError('invalid-color', 'Background color must be an opaque 6-digit hex color.')
  const { width, height } = sourceSize(image)
  assertSourceSize(width, height)
  const { canvas, context } = drawingContext(width, height)
  try {
    context.fillStyle = color
    context.fillRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    const rgba = context.getImageData(0, 0, width, height).data
    return { width, height, data: rgbaToRgb(rgba, width, height) }
  }
  catch (cause) {
    if (cause instanceof PngError) throw cause
    throw new PngError('composite-failed', 'Unable to composite this image.', { cause })
  }
  finally {
    release(canvas)
  }
}
