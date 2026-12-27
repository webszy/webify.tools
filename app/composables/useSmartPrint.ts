import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { BLACK_WHITE_MAX_BYTES, inspectBlackAndWhiteFile } from '~/processing/black-and-white/image'
import { readCompressionImageMetadata } from '~/processing/image-compression/image'
import { ProcessingError } from '~/processing/errors'
import { calculatePrintLayout } from '~/utils/print-layout'
import type { PrintLayoutImage, PrintLayoutOptions, PrintLayoutResult } from '~/utils/print-layout'
import { movePrintImage, nextPrintRotation } from '~/utils/smart-print-display'
import { maxPrintImages, printDefaults, printMarginUpperBound } from '~/processing/smart-print/constraints'
import { generatePrintPdf } from '~/processing/smart-print/pdf'
import { getPrintImageQuality, type PrintImageQuality } from '~/utils/smart-print-quality'

export interface UploadedPrintImage extends PrintLayoutImage {
  file: File
  serial: number
  mimeType: string
  name: string
  previewUrl: string
}

type UploadIssue = { code: 'invalid' | 'format' | 'animated' | 'tooLarge' | 'limit', name: string }
export type PrintMode = 'auto' | 1 | 2 | 4 | 6

export function useSmartPrint() {
  const images = shallowRef<UploadedPrintImage[]>([])
  const issues = shallowRef<UploadIssue[]>([])
  const reading = ref(false)
  const completed = ref(0)
  const total = ref(0)
  const mode = ref<PrintMode>(printDefaults.mode)
  const orientation = ref<'portrait' | 'landscape'>(printDefaults.orientation)
  const marginInput = ref(String(printDefaults.margin))
  const gapInput = ref(String(printDefaults.gap))
  const maxImages = maxPrintImages
  const exporting = ref(false)
  const outputBytes = ref<number>()
  const exportError = ref('')
  const downloadStarted = ref(false)
  const exportChanged = ref(false)
  let exportGeneration = 0
  let exportController: AbortController | undefined
  const downloads = new Map<string, ReturnType<typeof setTimeout>>()
  let generation = 0
  let nextId = 0
  let controller: AbortController | undefined

  const margin = computed(() => marginInput.value.trim() ? Number(marginInput.value) : Number.NaN)
  const gap = computed(() => gapInput.value.trim() ? Number(gapInput.value) : Number.NaN)
  const layoutState = computed<{ result: PrintLayoutResult | null, error: 'margin' | 'gap' | 'layout' | null }>(() => {
    const marginMm = margin.value
    const gapMm = gap.value
    if (!Number.isFinite(marginMm) || marginMm < 0 || marginMm >= printMarginUpperBound) return { result: null, error: 'margin' }
    if (!Number.isFinite(gapMm) || gapMm < 0) return { result: null, error: 'gap' }
    const common = {
      images: images.value.map(({ id, widthPx, heightPx, rotation }) => ({ id, widthPx, heightPx, rotation })),
      paper: 'A4' as const, orientation: orientation.value, marginMm, gapMm,
    }
    const options: PrintLayoutOptions = mode.value === 'auto'
      ? { ...common, mode: 'auto' }
      : { ...common, mode: 'grid', grid: mode.value }
    try { return { result: calculatePrintLayout(options), error: null } }
    catch { return { result: null, error: 'layout' } }
  })
  const canExport = computed(() => !reading.value && !exporting.value && Boolean(layoutState.value.result?.pages.length))
  const qualityById = computed<Record<string, PrintImageQuality>>(() => {
    const sources = new Map(images.value.map(image => [image.id, image]))
    return Object.fromEntries((layoutState.value.result?.pages ?? []).flatMap(page => page.items.flatMap(item => {
      const image = sources.get(item.imageId)
      return image ? [[item.imageId, getPrintImageQuality(image, item)]] : []
    })))
  })
  const veryLowCount = computed(() => Object.values(qualityById.value).filter(quality => quality.level === 'veryLow').length)
  const smallMargin = computed(() => marginInput.value.trim() !== '' && Number(marginInput.value) >= 0 && Number(marginInput.value) < 5)

  function releaseDownloads() {
    for (const [url, timer] of downloads) { clearTimeout(timer); URL.revokeObjectURL(url) }
    downloads.clear()
  }

  function cancelExport() {
    exportGeneration++
    exportController?.abort()
    exportController = undefined
    exporting.value = false
    exportChanged.value = false
    outputBytes.value = undefined
    downloadStarted.value = false
    exportError.value = ''
  }

  function invalidateExport() {
    const changed = exporting.value || exportChanged.value
    cancelExport()
    exportChanged.value = changed && images.value.length > 0
  }
  watch([images, mode, orientation, margin, gap], invalidateExport, { flush: 'sync' })

  async function downloadPdf() {
    if (!canExport.value) return
    const result = layoutState.value.result!
    // Copy only geometry and immutable Files before the first await; editing stays usable.
    const snapshot = {
      layout: { pages: result.pages.map(page => ({ ...page, items: page.items.map(item => ({ ...item })) })) },
      images: images.value.map(({ id, file, widthPx, heightPx }) => ({ id, file, widthPx, heightPx })),
    }
    const current = new AbortController()
    const token = ++exportGeneration
    exportController = current
    exporting.value = true
    exportChanged.value = false
    exportError.value = ''
    outputBytes.value = undefined
    downloadStarted.value = false
    try {
      const blob = await generatePrintPdf(snapshot, { signal: current.signal })
      if (token !== exportGeneration || current.signal.aborted) return
      const url = URL.createObjectURL(blob)
      // Every download gets its full grace period, including rapid successive downloads.
      const timer = setTimeout(() => { URL.revokeObjectURL(url); downloads.delete(url) }, 60_000)
      downloads.set(url, timer)
      const link = document.createElement('a')
      link.href = url; link.download = 'smart-print-a4.pdf'
      try {
        document.body.append(link)
        try { link.click() }
        finally { link.remove() }
      }
      catch {
        clearTimeout(timer); downloads.delete(url); URL.revokeObjectURL(url)
        throw new ProcessingError('processing-failed', 'pdfDownloadFailed')
      }
      if (token !== exportGeneration || current.signal.aborted) return
      outputBytes.value = blob.size
      downloadStarted.value = true
    }
    catch (cause) {
      if (token !== exportGeneration || current.signal.aborted) return
      exportError.value = cause instanceof ProcessingError && ['pdfEmpty', 'pdfInvalidLayout', 'pdfMissingImage', 'pdfInvalidImage', 'pdfTooLarge', 'pdfFailed', 'pdfDownloadFailed'].includes(cause.message) ? cause.message : 'pdfFailed'
    }
    finally { if (token === exportGeneration) { exporting.value = false; exportController = undefined } }
  }

  function cancel() {
    generation++
    controller?.abort()
    controller = undefined
    reading.value = false
  }

  function clear() {
    cancel()
    cancelExport()
    for (const image of images.value) URL.revokeObjectURL(image.previewUrl)
    images.value = []
    issues.value = []
    completed.value = 0
    total.value = 0
  }

  function remove(id: string) {
    const image = images.value.find(item => item.id === id)
    if (!image) return
    images.value = images.value.filter(item => item.id !== id)
    URL.revokeObjectURL(image.previewUrl)
  }

  function move(id: string, direction: -1 | 1) {
    const index = images.value.findIndex(image => image.id === id)
    if (index < 0) return
    images.value = movePrintImage(images.value, id, index + direction)
  }

  function reorder(id: string, targetId: string, edge: 'before' | 'after') {
    if (id === targetId) return
    const from = images.value.findIndex(image => image.id === id)
    const target = images.value.findIndex(image => image.id === targetId)
    if (from < 0 || target < 0) return
    const to = target + (edge === 'after' ? 1 : 0) - (from < target ? 1 : 0)
    images.value = movePrintImage(images.value, id, to)
  }

  function rotate(id: string) {
    images.value = images.value.map(image => image.id === id
      ? { ...image, rotation: nextPrintRotation(image.rotation) } : image)
  }

  async function addFiles(files: File[]) {
    if (reading.value || !files.length) return
    issues.value = []
    if (images.value.length + files.length > maxImages) {
      issues.value = [{ code: 'limit', name: '' }]
      return
    }
    invalidateExport()
    const current = new AbortController()
    const token = ++generation
    controller = current
    reading.value = true
    completed.value = 0
    total.value = files.length
    try {
      for (const file of files) {
        try {
          // Reuse the existing bounded JPEG/PNG/WebP header inspector before decoding.
          const header = await inspectBlackAndWhiteFile(file, current.signal)
          if (token !== generation || current.signal.aborted) return
          const metadata = await readCompressionImageMetadata(file, current.signal)
          if (token !== generation || current.signal.aborted) return
          const previewUrl = URL.createObjectURL(file)
          const image: UploadedPrintImage = {
            id: `smart-print-${++nextId}`, serial: nextId, mimeType: header.mimeType, file, name: file.name, widthPx: metadata.width,
            heightPx: metadata.height, rotation: 0, previewUrl,
          }
          images.value = [...images.value, image]
        }
        catch (cause) {
          if (token !== generation || current.signal.aborted) return
          let code: UploadIssue['code'] = 'invalid'
          if (cause instanceof ProcessingError) {
            if (cause.message === 'tooLarge') code = 'tooLarge'
            else if (/animated/i.test(cause.message)) code = 'animated'
            else if (cause.code === 'unsupported-format') code = 'format'
          }
          issues.value = [...issues.value, { code, name: file.name }]
        }
        completed.value++
      }
    }
    finally {
      if (token === generation) { reading.value = false; controller = undefined }
    }
  }

  function invalid(selection: { code: 'type' | 'size' | 'count', files: File[] }) {
    // The picker reports the original batch: validate independently so one bad file
    // does not discard its valid neighbors. Count limits still reject the whole batch.
    if (selection.code === 'count') issues.value = [{ code: 'limit', name: '' }]
    else void addFiles(selection.files)
  }

  onBeforeUnmount(() => { clear(); releaseDownloads() })
  return { outputBytes, margin, gap, images, issues, reading, completed, total, mode, orientation, marginInput, gapInput, layoutState, qualityById, veryLowCount, smallMargin, maxImages, maxBytes: BLACK_WHITE_MAX_BYTES, addFiles, invalid, remove, move, reorder, rotate, clear, cancel, canExport, exporting, exportChanged, exportError, downloadStarted, downloadPdf, cancelExport }
}
