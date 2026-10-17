/**
 * Minimal ambient declarations for the browser-oriented dependencies that do not
 * ship a usable type entry point for the subpath this project imports.
 *
 * - `mammoth` has no bundled types at all. Only the two entry points this project
 *   actually uses are declared: `extractRawText` for the File Word Counter and
 *   `convertToHtml` for the Document Viewer.
 * - `cfb` declares its types at the package root, but its CommonJS main file has no
 *   extension, so the explicit `cfb/cfb.js` subpath is imported instead.
 *
 * This file lives at the `processing` root because more than one processor depends
 * on it; a second `declare module` for the same specifier elsewhere would be a
 * conflict rather than a refinement.
 */

declare module 'mammoth/mammoth.browser.js' {
  export interface MammothMessage {
    type: string
    message: string
  }

  export interface MammothRawTextResult {
    value: string
    messages: MammothMessage[]
  }

  export interface MammothHtmlResult {
    value: string
    messages: MammothMessage[]
  }

  /**
   * An image converter receives one embedded image and returns the attributes of
   * the `<img>` element that should replace it. `images.dataUri` is the one this
   * project uses, because it inlines the bytes rather than writing a file.
   */
  export type MammothImageConverter = (element: unknown, messages: MammothMessage[]) => unknown

  export interface MammothOptions {
    convertImage?: MammothImageConverter
    /** When false, the parser refuses to read anything outside the archive. */
    externalFileAccess?: boolean
  }

  export function extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<MammothRawTextResult>
  export function convertToHtml(input: { arrayBuffer: ArrayBuffer }, options?: MammothOptions): Promise<MammothHtmlResult>

  export const images: { dataUri: MammothImageConverter }

  const mammoth: {
    extractRawText: typeof extractRawText
    convertToHtml: typeof convertToHtml
    images: typeof images
  }
  export default mammoth
}

declare module 'cfb/cfb.js' {
  export * from 'cfb'
}
