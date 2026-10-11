import { blurRadius, effectPixels, pixelBlockSize, regionPixelRect } from './geometry'
import type { RedactionMode, RedactionRegion } from './types'
import { SOLID_RGBA } from './types'

function blurHorizontal(src: Uint8ClampedArray, width: number, height: number, radius: number): Uint8ClampedArray {
  const dst = new Uint8ClampedArray(src.length)
  const windowSize = radius * 2 + 1
  for (let y = 0; y < height; y += 1) {
    let red = 0
    let green = 0
    let blue = 0
    let alpha = 0
    for (let offset = -radius; offset <= radius; offset += 1) {
      const x = Math.min(width - 1, Math.max(0, offset))
      const index = (y * width + x) * 4
      red += src[index]!
      green += src[index + 1]!
      blue += src[index + 2]!
      alpha += src[index + 3]!
    }
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4
      dst[index] = Math.round(red / windowSize)
      dst[index + 1] = Math.round(green / windowSize)
      dst[index + 2] = Math.round(blue / windowSize)
      dst[index + 3] = Math.round(alpha / windowSize)
      const add = (y * width + Math.min(width - 1, x + radius + 1)) * 4
      const remove = (y * width + Math.max(0, x - radius)) * 4
      red += src[add]! - src[remove]!
      green += src[add + 1]! - src[remove + 1]!
      blue += src[add + 2]! - src[remove + 2]!
      alpha += src[add + 3]! - src[remove + 3]!
    }
  }
  return dst
}

function blurVertical(src: Uint8ClampedArray, width: number, height: number, radius: number): Uint8ClampedArray {
  const dst = new Uint8ClampedArray(src.length)
  const windowSize = radius * 2 + 1
  for (let x = 0; x < width; x += 1) {
    let red = 0
    let green = 0
    let blue = 0
    let alpha = 0
    for (let offset = -radius; offset <= radius; offset += 1) {
      const y = Math.min(height - 1, Math.max(0, offset))
      const index = (y * width + x) * 4
      red += src[index]!
      green += src[index + 1]!
      blue += src[index + 2]!
      alpha += src[index + 3]!
    }
    for (let y = 0; y < height; y += 1) {
      const index = (y * width + x) * 4
      dst[index] = Math.round(red / windowSize)
      dst[index + 1] = Math.round(green / windowSize)
      dst[index + 2] = Math.round(blue / windowSize)
      dst[index + 3] = Math.round(alpha / windowSize)
      const add = (Math.min(height - 1, y + radius + 1) * width + x) * 4
      const remove = (Math.max(0, y - radius) * width + x) * 4
      red += src[add]! - src[remove]!
      green += src[add + 1]! - src[remove + 1]!
      blue += src[add + 2]! - src[remove + 2]!
      alpha += src[add + 3]! - src[remove + 3]!
    }
  }
  return dst
}

/** Two clamped box passes. Edge pixels repeat so the region stays opaque. */
export function blurRgba(pixels: Uint8ClampedArray, width: number, height: number, radius: number): Uint8ClampedArray {
  const amount = Math.max(0, Math.round(radius))
  if (amount < 1 || width < 1 || height < 1) return pixels.slice()
  let current = pixels
  for (let pass = 0; pass < 2; pass += 1) {
    current = blurVertical(blurHorizontal(current, width, height, amount), width, height, amount)
  }
  return current
}

/** Average each block, then fill it. That is downsample followed by nearest-neighbor upscale. */
export function pixelateRgba(pixels: Uint8ClampedArray, width: number, height: number, block: number): Uint8ClampedArray {
  const output = new Uint8ClampedArray(pixels.length)
  const size = Math.max(1, Math.round(block))
  for (let top = 0; top < height; top += size) {
    for (let left = 0; left < width; left += size) {
      const blockWidth = Math.min(size, width - left)
      const blockHeight = Math.min(size, height - top)
      let red = 0
      let green = 0
      let blue = 0
      let alpha = 0
      const count = blockWidth * blockHeight
      for (let y = top; y < top + blockHeight; y += 1) {
        for (let x = left; x < left + blockWidth; x += 1) {
          const index = (y * width + x) * 4
          red += pixels[index]!
          green += pixels[index + 1]!
          blue += pixels[index + 2]!
          alpha += pixels[index + 3]!
        }
      }
      red = Math.round(red / count)
      green = Math.round(green / count)
      blue = Math.round(blue / count)
      alpha = Math.round(alpha / count)
      for (let y = top; y < top + blockHeight; y += 1) {
        for (let x = left; x < left + blockWidth; x += 1) {
          const index = (y * width + x) * 4
          output[index] = red
          output[index + 1] = green
          output[index + 2] = blue
          output[index + 3] = alpha
        }
      }
    }
  }
  return output
}

export function fillSolidRgba(pixels: Uint8ClampedArray): Uint8ClampedArray {
  const output = new Uint8ClampedArray(pixels.length)
  for (let index = 0; index < output.length; index += 4) {
    output[index] = SOLID_RGBA[0]
    output[index + 1] = SOLID_RGBA[1]
    output[index + 2] = SOLID_RGBA[2]
    output[index + 3] = SOLID_RGBA[3]
  }
  return output
}

export function redactPatch(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  type: RedactionMode,
  block: number,
  radius: number,
): Uint8ClampedArray {
  if (type === 'solid') return fillSolidRgba(pixels)
  if (type === 'pixelate') return pixelateRgba(pixels, width, height, block)
  return blurRgba(pixels, width, height, radius)
}

function extractRect(pixels: Uint8ClampedArray, imageWidth: number, rect: { x: number, y: number, width: number, height: number }): Uint8ClampedArray {
  const patch = new Uint8ClampedArray(rect.width * rect.height * 4)
  for (let y = 0; y < rect.height; y += 1) {
    const start = ((rect.y + y) * imageWidth + rect.x) * 4
    patch.set(pixels.subarray(start, start + rect.width * 4), y * rect.width * 4)
  }
  return patch
}

function writeRect(pixels: Uint8ClampedArray, imageWidth: number, rect: { x: number, y: number, width: number, height: number }, patch: Uint8ClampedArray): void {
  for (let y = 0; y < rect.height; y += 1) {
    const start = ((rect.y + y) * imageWidth + rect.x) * 4
    pixels.set(patch.subarray(y * rect.width * 4, (y + 1) * rect.width * 4), start)
  }
}

/**
 * Apply regions in array order to a copy of the bitmap.
 * sourceWidth/sourceHeight size the shared blur and pixel blocks; width/height
 * are the bitmap being painted, which may be the preview resolution.
 */
export function applyRedactionsToPixels(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  regions: readonly RedactionRegion[],
  sourceWidth = width,
  sourceHeight = height,
): Uint8ClampedArray {
  const output = new Uint8ClampedArray(pixels)
  const block = effectPixels(sourceWidth, width, pixelBlockSize(sourceWidth, sourceHeight))
  const radius = effectPixels(sourceWidth, width, blurRadius(sourceWidth, sourceHeight))
  for (const region of regions) {
    const rect = regionPixelRect(region, width, height, sourceWidth, sourceHeight)
    if (!rect) continue
    const patch = extractRect(output, width, rect)
    writeRect(output, width, rect, redactPatch(patch, rect.width, rect.height, region.type, block, radius))
  }
  return output
}
