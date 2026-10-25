export type ThumbnailErrorReason =
  /** The captured frame is empty, stale or unusable. */
  | 'frame'
  /** The title cannot be laid out inside the allowed number of lines. */
  | 'title-too-long'
  /** The crop rectangle is outside the frame or has no area. */
  | 'crop'
  /** The canvas could not be created or drawn on. */
  | 'canvas'
  /** The requested output exceeds what this browser can rasterise. */
  | 'too-large'
  | 'encode'
  | 'empty'
  | 'mime'
  | 'decode'

export class ThumbnailError extends Error {
  readonly reason: ThumbnailErrorReason

  constructor(reason: ThumbnailErrorReason, message: string = reason, options?: ErrorOptions) {
    super(message, options)
    this.name = 'ThumbnailError'
    this.reason = reason
  }
}
