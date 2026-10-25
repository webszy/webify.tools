import { ProcessingError } from '../errors'

/** Why a contact sheet could not be produced, for page-level messaging. */
export type ContactSheetFailure =
  | 'invalid-settings'
  | 'too-large'
  | 'canvas'
  | 'seek'
  | 'frame'
  | 'draw'
  | 'encode'
  | 'empty'
  | 'mime'
  | 'decode'

/**
 * A contact sheet failure that still behaves like any other ProcessingError
 * (notably `code: 'cancelled'` for aborts), plus a stable reason the page maps
 * to a translated message.
 */
export class ContactSheetError extends ProcessingError {
  readonly reason: ContactSheetFailure

  constructor(reason: ContactSheetFailure, message: string, options?: ErrorOptions) {
    super(reason === 'invalid-settings' ? 'invalid-input' : 'processing-failed', message, options)
    this.name = 'ContactSheetError'
    this.reason = reason
  }
}
