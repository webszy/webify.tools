import { signatureFormat } from '../document-viewer/detect'
import { PDF_NO_TEXT_MESSAGE, PDF_PASSWORD_MESSAGE } from '../file-text/messages'
import { readPdfTextPages } from '../file-text/pdf'
import { ExtractorError, limits, type DocumentModel } from './types'

export async function parsePdfDocument(bytes: Uint8Array, signal?: AbortSignal): Promise<Extract<DocumentModel, { format: 'pdf' }>> {
  if (!bytes.length) throw new ExtractorError('empty')
  if (bytes.length > limits.bytes) throw new ExtractorError('tooLarge')
  if (signatureFormat(bytes) !== 'pdf') throw new ExtractorError('invalidFile')
  try {
    const pages = await readPdfTextPages(bytes, signal, { pages: limits.pages, characters: limits.characters, runs: limits.pdfRuns })
    let count = 0
    return {
      format: 'pdf',
      pages: pages.map((text, index) => {
        const blocks = text.trimEnd().split('\n')
        count += blocks.length
        if (count > limits.blocks || blocks.some(block => block.length > 32767)) throw new ExtractorError('tooLarge')
        return { number: index + 1, blocks }
      }),
    }
  }
  catch (cause) {
    if (cause instanceof ExtractorError) throw cause
    if (cause instanceof Error) {
      if (cause.message === PDF_NO_TEXT_MESSAGE) throw new ExtractorError('noText')
      if (cause.message === PDF_PASSWORD_MESSAGE) throw new ExtractorError('encrypted')
      if (cause.message === 'tooLarge') throw new ExtractorError('tooLarge')
    }
    throw new ExtractorError('invalidFile')
  }
}
