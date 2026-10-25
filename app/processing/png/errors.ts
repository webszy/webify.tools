export type PngErrorCode =
  | 'invalid-signature'
  | 'missing-ihdr'
  | 'truncated'
  | 'bad-chunk-length'
  | 'bad-crc'
  | 'bad-dimensions'
  | 'unsupported'
  | 'trailing'
  | 'animated'
  | 'too-large'
  | 'decode-failed'
  | 'invalid-color'
  | 'composite-failed'
  | 'browser-only'
  | 'invalid-rgb'
  | 'encode-failed'
  | 'validation-failed'

export class PngError extends Error {
  readonly code: PngErrorCode

  constructor(code: PngErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'PngError'
    this.code = code
  }
}
