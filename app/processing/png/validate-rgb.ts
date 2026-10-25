import { decode } from 'fast-png'
import { PngError } from './errors'
import { inspectPng } from './inspect'
import type { PngValidationResult } from './types'

function failed(errors: string[], partial: Partial<PngValidationResult> = {}): PngValidationResult {
  return {
    valid: false,
    width: partial.width ?? 0,
    height: partial.height ?? 0,
    bitDepth: partial.bitDepth ?? 0,
    colorType: partial.colorType ?? -1,
    hasTransparency: partial.hasTransparency ?? false,
    errors,
  }
}

/** Prove an encoded file is an opaque 8-bit RGB PNG. A short header check is not enough. */
export function validateRgbPng(bytes: Uint8Array, expected?: { width: number, height: number }): PngValidationResult {
  let info
  try {
    info = inspectPng(bytes)
  }
  catch (cause) {
    return failed([cause instanceof PngError ? cause.code : 'structure'])
  }

  const hasTransparency = info.hasAlphaChannel || info.hasTransparencyChunk
  const errors: string[] = []
  if (info.bitDepth !== 8) errors.push('bit-depth')
  if (info.colorType !== 2) errors.push('color-type')
  if (hasTransparency) errors.push('transparency')
  if (info.isAnimated) errors.push('animation')
  if (expected && (info.width !== expected.width || info.height !== expected.height)) errors.push('dimensions')

  try {
    const decoded = decode(bytes, { checkCrc: true })
    const count = info.width * info.height * 3
    if (decoded.width !== info.width || decoded.height !== info.height || decoded.depth !== 8 || decoded.channels !== 3 || decoded.data.length !== count) {
      errors.push('decode')
    }
  }
  catch {
    errors.push('decode')
  }

  return {
    valid: errors.length === 0,
    width: info.width,
    height: info.height,
    bitDepth: info.bitDepth,
    colorType: info.colorType,
    hasTransparency,
    errors,
  }
}
