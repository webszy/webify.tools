import { ProcessingError } from '../errors'
import { checkpoint, loadPdf, type PdfTaskContext } from '../pdf/info'
import { copyPdfPages } from '../pdf/pages'
import { assertPageGroups } from './ranges'

const SAVE_OPTIONS = { addDefaultPage: false, updateFieldAppearances: false, objectsPerTick: 25 }

export interface SplitPdfPart {
  pages: number[]
  bytes: Uint8Array
}

/** Create one PDF per group, copying the requested 1-based pages in written order. */
export async function splitPdfBytes(source: Uint8Array, groups: readonly (readonly number[])[], context: PdfTaskContext = {}): Promise<SplitPdfPart[]> {
  checkpoint(context)
  context.onProgress?.({ value: 0, stage: 'reading', message: 'Reading PDF…' })
  const document = await loadPdf(source, context)
  assertPageGroups(groups, document.getPageCount())
  const total = groups.reduce((sum, group) => sum + group.length, 0)
  const { PDFDocument } = await import('pdf-lib')
  const outputs: SplitPdfPart[] = []
  let copied = 0
  context.onProgress?.({ value: 0, stage: 'creating', message: 'Creating files…' })
  for (const group of groups) {
    checkpoint(context)
    const output = await PDFDocument.create()
    const pages = await copyPdfPages(document, output, group.map(page => page - 1), context)
    for (const page of pages) {
      checkpoint(context)
      output.addPage(page)
      copied += 1
      context.onProgress?.({ value: copied / total, stage: 'creating', message: 'Creating files…' })
    }
    context.onProgress?.({ value: copied / total, stage: 'saving', message: 'Saving PDFs…' })
    const bytes = await output.save(SAVE_OPTIONS)
    checkpoint(context)
    if (output.getPageCount() !== group.length || !bytes.byteLength) {
      throw new ProcessingError('processing-failed', 'Unable to split this PDF.')
    }
    outputs.push({ pages: [...group], bytes })
  }
  return outputs
}
