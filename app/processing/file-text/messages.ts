/**
 * Stable, user-facing messages for the File Word Counter.
 *
 * The strings are the contract with `app/i18n/localize-message.ts`: each one is
 * mapped to a catalog key there, so the page renders localized copy without
 * re-deriving it. `PDF_PASSWORD_MESSAGE` and `PDF_UNREADABLE_MESSAGE` are
 * re-exported from the existing PDF module so the two tools cannot drift apart.
 */
export { PDF_PASSWORD_MESSAGE, PDF_UNREADABLE_MESSAGE } from '../pdf/info'

export const UNSUPPORTED_FILE_MESSAGE = 'Unsupported file type. Choose a PDF, DOC, DOCX, TXT, or Markdown file.'
export const FILE_TOO_LARGE_MESSAGE = 'This file is too large to read in your browser.'
export const EMPTY_FILE_MESSAGE = 'This file is empty.'
export const FILE_READ_FAILED_MESSAGE = 'Unable to read this file.'

/** A PDF with no text layer. Reported as an error, never as `0 words`. */
export const PDF_NO_TEXT_MESSAGE = 'No extractable text found. This PDF may be scanned or image-based.'
export const DOC_NO_TEXT_MESSAGE = 'No extractable text found in this document.'
export const DOCX_NO_TEXT_MESSAGE = 'No extractable text found in this document.'

export const DOC_UNREADABLE_MESSAGE = 'Unable to read this DOC file. It may be damaged.'
export const DOCX_UNREADABLE_MESSAGE = 'Unable to read this DOCX file. It may be damaged.'
export const DOC_PASSWORD_MESSAGE = 'This DOC file is password-protected and isn’t supported yet.'
export const DOCX_PASSWORD_MESSAGE = 'This DOCX file is password-protected and isn’t supported yet.'
