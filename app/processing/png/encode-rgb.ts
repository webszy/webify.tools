import { encode } from 'fast-png'
import { PngError } from './errors'
import { PNG_MAX_DIMENSION, PNG_MAX_PIXELS } from './limits'
import type { RgbImageData } from './types'
import { validateRgbPng } from './validate-rgb'

function assertRgbImage(image: RgbImageData) {
  const { width, height, data } = image
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new PngError('invalid-rgb', 'RGB width and height must be positive integers.')
  }
  if (width > PNG_MAX_DIMENSION || height > PNG_MAX_DIMENSION || width * height > PNG_MAX_PIXELS) {
    throw new PngError('too-large', 'This image is too large to encode as an RGB PNG.')
  }
  if (!(data instanceof Uint8Array)) throw new PngError('invalid-rgb', 'RGB pixels must be a Uint8Array.')
  if (data.length !== width * height * 3) {
    throw new PngError('invalid-rgb', 'RGB pixel data must contain exactly three bytes per pixel.')
  }
}

/**
 * Encode tightly packed 8-bit RGB bytes. Canvas ImageData is RGBA and must be
 * converted before it reaches this function. A canvas PNG export is not used,
 * because it does not guarantee color type 2.
 */
export function encodeRgbPng(image: RgbImageData): Uint8Array {
  assertRgbImage(image)
  let encoded: Uint8Array
  try {
    encoded = encode({
      width: image.width,
      height: image.height,
      data: image.data,
      channels: 3,
      depth: 8,
    })
  }
  catch (cause) {
    throw new PngError('encode-failed', 'Unable to encode this RGB PNG.', { cause })
  }
  if (!(encoded instanceof Uint8Array) || encoded.length < 8) {
    throw new PngError('encode-failed', 'The RGB PNG encoder returned an empty file.')
  }
  const validation = validateRgbPng(encoded, { width: image.width, height: image.height })
  if (!validation.valid) throw new PngError('validation-failed', 'The encoded PNG is not an opaque 8-bit RGB PNG.')
  return encoded
}
