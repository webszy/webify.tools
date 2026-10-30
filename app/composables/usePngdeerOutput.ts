import type { PreviewImage } from '~/components/image/types'
import { formatImageBytes, compressedImageFilename } from '~/processing/image-compression/image'
import { PngdeerProcessor, type PngdeerResult } from '~/processing/pngdeer/processor'

export function usePngdeerOutput() {
  const { t } = useI18n()
  const message = (key: string) => t(`pages.pngdeer.${key}`)
  const processor = new PngdeerProcessor()
  const result = shallowRef<PngdeerResult | null>(null)
  const outputUrl = ref('')
  const outputPreviewOpen = ref(false)
  const processing = ref(false)
  const outputError = ref('')
  const outputNotice = ref('')
  const outputFilename = ref('')
  const outputMeta = computed(() => result.value ? `${result.value.mimeType === 'image/jpeg' ? 'JPEG' : 'PNG'} · ${result.value.width} × ${result.value.height} · ${formatImageBytes(result.value.blob.size)}` : '')
  const outputPreviewItems = computed<PreviewImage[]>(() => outputUrl.value ? [{ id: outputUrl.value, src: outputUrl.value, label: outputFilename.value, alt: t('common.processedImage'), meta: outputMeta.value }] : [])
  let controller: AbortController | undefined
  let generation = 0
  let downloadUrl = ''
  let downloadTimer: ReturnType<typeof setTimeout> | undefined

  function releaseDownload() {
    clearTimeout(downloadTimer)
    if (downloadUrl) URL.revokeObjectURL(downloadUrl)
    downloadUrl = ''
  }
  function clearResult() {
    outputPreviewOpen.value = false
    if (outputUrl.value) URL.revokeObjectURL(outputUrl.value)
    outputUrl.value = ''
    result.value = null
    outputFilename.value = ''
  }
  function cancelTransform() {
    generation++
    controller?.abort()
    controller = undefined
    processor.dispose()
    processing.value = false
    outputNotice.value = 'cancelled'
  }
  function resetOutput() {
    cancelTransform()
    clearResult()
    releaseDownload()
    outputError.value = ''
    outputNotice.value = ''
  }
  async function runTransform(input: File) {
    if (processing.value) return
    clearResult()
    releaseDownload()
    outputError.value = ''
    outputNotice.value = 'compressing'
    processing.value = true
    const token = ++generation
    const current = new AbortController()
    controller = current
    try {
      const output = await processor.process(input, { signal: current.signal, onProgress: progress => { if (token === generation) outputNotice.value = progress.message ?? 'compressing' } })
      if (token !== generation || current.signal.aborted) return
      outputUrl.value = URL.createObjectURL(output.blob)
      result.value = output
      outputFilename.value = output.keptOriginal ? input.name : compressedImageFilename(input.name, output.mimeType)
      outputNotice.value = output.keptOriginal ? 'kept' : 'done'
    }
    catch (cause) {
      if (token !== generation || current.signal.aborted) return
      outputNotice.value = ''
      const key = cause instanceof Error ? cause.message : 'failed'
      outputError.value = ['invalid', 'tooLarge', 'unsupportedJpeg', 'init', 'memory', 'failed'].includes(key) ? key : 'failed'
    }
    finally { if (token === generation) { processing.value = false; controller = undefined } }
  }
  function openOutputPreview(event: MouseEvent) {
    if (!outputUrl.value) return
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    outputPreviewOpen.value = true
  }
  function downloadImage() {
    if (!result.value) return
    try {
      releaseDownload()
      downloadUrl = URL.createObjectURL(result.value.blob)
      const link = document.createElement('a')
      link.href = downloadUrl; link.download = outputFilename.value
      document.body.append(link)
      try { link.click() }
      finally { link.remove() }
      downloadTimer = setTimeout(releaseDownload, 60_000)
    }
    catch { releaseDownload(); outputError.value = 'downloadFailed' }
  }
  onBeforeUnmount(resetOutput)
  return { message, result, outputUrl, outputMeta, outputPreviewOpen, outputPreviewItems, processing, outputError, outputNotice, runTransform, cancelTransform, resetOutput, openOutputPreview, downloadImage }
}
