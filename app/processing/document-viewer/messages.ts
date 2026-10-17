/**
 * Stable, user-facing messages for the Document Viewer.
 *
 * These strings are the contract with `app/i18n/localize-message.ts`: each one is
 * mapped to a catalog key there so the page renders localized copy. Messages that
 * the File Word Counter already owns are re-exported rather than re-typed, so the
 * two tools cannot drift apart.
 */

export { PDF_PASSWORD_MESSAGE, PDF_UNREADABLE_MESSAGE } from '../pdf/info'

/** No extension, no MIME and no signature agree on what this file is. */
export const VIEWER_UNSUPPORTED_MESSAGE = 'Unsupported file type. Choose a PDF, DOC, DOCX, TXT, or Markdown file.'

/**
 * The declared type and the actual bytes disagree, or the bytes are a container
 * the viewer refuses to classify. The file is rejected rather than guessed at.
 */
export const VIEWER_TYPE_MISMATCH_MESSAGE = 'The file contents do not match its extension, so the preview was blocked.'

/** Fail-closed copy used when a renderer cannot prove it is safe. */
export const VIEWER_UNSAFE_MESSAGE = 'We couldn’t safely preview this file.'

export const VIEWER_EMPTY_MESSAGE = 'This file is empty.'
export const VIEWER_TOO_LARGE_MESSAGE = 'This file is too large to read in your browser.'
export const VIEWER_READ_FAILED_MESSAGE = 'Unable to read this file.'
export const VIEWER_NO_CONTENT_MESSAGE = 'This document has no previewable content.'

export const DOC_UNREADABLE_MESSAGE = 'Unable to read this DOC file. It may be damaged.'
export const DOC_PASSWORD_MESSAGE = 'This DOC file is password-protected and isn’t supported yet.'
export const DOCX_UNREADABLE_MESSAGE = 'Unable to read this DOCX file. It may be damaged.'
export const DOCX_PASSWORD_MESSAGE = 'This DOCX file is password-protected and isn’t supported yet.'
