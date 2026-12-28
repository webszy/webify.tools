/** Conservative v0 cap. Image tools have no shared byte limit. */
export const SVG_MAX_BYTES = 5 * 1024 * 1024

export const svgPrecisionOptions = ['preserve', 2, 3, 4, 5] as const
export type SvgPrecision = typeof svgPrecisionOptions[number]

export interface SvgOptimizeOptions {
  precision: SvgPrecision
  multipass: boolean
  removeMetadata: boolean
  removeComments: boolean
}

export const defaultSvgOptimizeOptions: SvgOptimizeOptions = {
  precision: 'preserve',
  multipass: false,
  removeMetadata: false,
  removeComments: false,
}

export type SvgOptimizeErrorCode =
  | 'too-large'
  | 'unreadable'
  | 'unsupported-xml'
  | 'invalid'
  | 'unsafe'
  | 'optimize-failed'

export class SvgOptimizeError extends Error {
  readonly code: SvgOptimizeErrorCode

  constructor(code: SvgOptimizeErrorCode) {
    super(code)
    this.name = 'SvgOptimizeError'
    this.code = code
  }
}

export interface SvgSizeReport {
  originalSize: number
  optimizedSize: number
  /** Negative when the optimized file is larger than the original. */
  savedBytes: number
  /** Fraction removed. Negative when the output grows. */
  reductionRatio: number
}

const PRECISIONS = new Set<SvgPrecision>(svgPrecisionOptions)

/** DOCTYPE, DTD and entity declarations are unused and unsafe for this tool. */
const PROHIBITED_XML = /<!DOCTYPE\b|<!ENTITY\b|<!ELEMENT\b|<!ATTLIST\b|<!NOTATION\b/i

export function assertSvgByteSize(size: number): void {
  if (!Number.isFinite(size) || size < 0) throw new SvgOptimizeError('unreadable')
  if (size > SVG_MAX_BYTES) throw new SvgOptimizeError('too-large')
}

export function assertSupportedXml(source: string): void {
  if (PROHIBITED_XML.test(source)) throw new SvgOptimizeError('unsupported-xml')
}

export function assertSvgPrecision(precision: unknown): asserts precision is SvgPrecision {
  if (!PRECISIONS.has(precision as SvgPrecision)) throw new SvgOptimizeError('optimize-failed')
}

/** UTF-8 byte length. `String.length` counts UTF-16 code units, not file bytes. */
export function utf8Bytes(value: string): number {
  return new TextEncoder().encode(value).length
}

export function svgSizeReport(originalSize: number, optimizedSize: number): SvgSizeReport {
  const savedBytes = originalSize - optimizedSize
  return {
    originalSize,
    optimizedSize,
    savedBytes,
    reductionRatio: originalSize > 0 ? savedBytes / originalSize : 0,
  }
}

/** Control characters and path punctuation are stripped from the source name. */
export function svgOutputFilename(name: string, suffix: string): string {
  const safeName = [...name].map(character => {
    const code = character.charCodeAt(0)
    return code < 32 || code === 127 ? '_' : character
  }).join('')
  const base = safeName
    .replace(/\.[^.]*$/, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '') || 'image'
  return `${base}${suffix}`
}

export function optimizedSvgFilename(name: string): string {
  return svgOutputFilename(name, '-optimized.svg')
}
