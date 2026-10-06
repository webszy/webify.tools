import type { PreviewImage } from '~/components/image/types'
import { imageCompressionError, formatImageBytes } from '~/processing/image-compression/image'
import { ImageTransformProcessor, transformFilename } from '~/processing/image-transform/processor'
import type { ImageTransformInput, ImageTransformResult } from '~/processing/image-transform/processor'

export function useImageTransformOutput() {
  const processor = new ImageTransformProcessor()
  const result = shallowRef<ImageTransformResult | null>(null)
  const outputUrl = ref('')
  const outputPreviewOpen = ref(false)
  const processing = ref(false)
  const outputError = ref('')
  const outputNotice = ref('')
  const outputFilename = ref('')
  const outputMeta = computed(() => result.value ? `${{ 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' }[result.value.mimeType]} · ${result.value.width} × ${result.value.height} · ${formatImageBytes(result.value.blob.size)}` : '')
  const outputPreviewItems = computed<PreviewImage[]>(() => outputUrl.value ? [{ id: outputUrl.value, src: outputUrl.value, label: outputFilename.value, alt: 'Processed image', meta: outputMeta.value }] : [])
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
    outputNotice.value = 'Processing cancelled. Your original image is ready.'
  }
  function resetOutput() {
    cancelTransform()
    clearResult()
    releaseDownload()
    outputError.value = ''
    outputNotice.value = ''
  }
  async function runTransform(input: ImageTransformInput) {
    if (processing.value) return
    clearResult()
    releaseDownload()
    outputError.value = ''
    outputNotice.value = 'Processing image…'
    processing.value = true
    const token = ++generation
    const current = new AbortController()
    controller = current
    try {
      const output = await processor.process(input, { signal: current.signal, onProgress: progress => { if (token === generation) outputNotice.value = progress.message ?? 'Processing image…' } })
      if (token !== generation || current.signal.aborted) return
      outputUrl.value = URL.createObjectURL(output.blob)
      result.value = output
      outputFilename.value = transformFilename(input.file.name, output.mimeType, input.kind)
      outputNotice.value = input.kind === 'png' && output.blob.size >= input.file.size ? 'Already optimized. Download keeps the original image.' : 'Done. Your download is ready.'
    }
    catch (cause) {
      if (token !== generation || current.signal.aborted) return
      outputNotice.value = ''
      outputError.value = imageCompressionError(cause, 'Unable to process this image.').message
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
    catch { releaseDownload(); outputError.value = 'Unable to download this image. Try again.' }
  }
  onBeforeUnmount(resetOutput)
  return { result, outputUrl, outputMeta, outputPreviewOpen, outputPreviewItems, processing, outputError, outputNotice, runTransform, cancelTransform, resetOutput, openOutputPreview, downloadImage }
}
