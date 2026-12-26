import { ProcessingError } from '../errors'
import { checkpoint, loadPdf, PDF_UNREADABLE_MESSAGE, type PdfTaskContext } from '../pdf/info'
import { copyPdfPages } from '../pdf/pages'
import { minimumMergeFiles } from './constraints'

const SAVE_OPTIONS = { addDefaultPage: false, updateFieldAppearances: false, objectsPerTick: 25 }

/** Copy every page of each source, in the given source order, into one PDF. */
export async function mergePdfBytes(sources: readonly Uint8Array[], context: PdfTaskContext = {}): Promise<{ bytes: Uint8Array, pageCount: number }> {
  checkpoint(context)
  if (sources.length < minimumMergeFiles) throw new ProcessingError('invalid-input', 'Add at least one more PDF.')
  context.onProgress?.({ value: 0, stage: 'reading', message: 'Reading PDFs…' })
  const documents = []
  for (const source of sources) {
    checkpoint(context)
    documents.push(await loadPdf(source, context))
  }
  const total = documents.reduce((sum, document) => sum + document.getPageCount(), 0)
  if (total < 1) throw new ProcessingError('invalid-input', PDF_UNREADABLE_MESSAGE)
  const { PDFDocument } = await import('pdf-lib')
  const merged = await PDFDocument.create()
  let copied = 0
  context.onProgress?.({ value: 0, stage: 'combining', message: 'Combining pages…' })
  for (const document of documents) {
    const pages = await copyPdfPages(document, merged, document.getPageIndices(), context)
    for (const page of pages) {
      checkpoint(context)
      merged.addPage(page)
      copied += 1
      context.onProgress?.({ value: copied / total, stage: 'combining', message: 'Combining pages…' })
    }
  }
  checkpoint(context)
  if (merged.getPageCount() !== total) throw new ProcessingError('processing-failed', 'Unable to merge these PDFs.')
  context.onProgress?.({ value: copied / total, stage: 'saving', message: 'Saving PDF…' })
  const bytes = await merged.save(SAVE_OPTIONS)
  checkpoint(context)
  if (!bytes.byteLength) throw new ProcessingError('processing-failed', 'Unable to merge these PDFs.')
  return { bytes, pageCount: merged.getPageCount() }
}
