import { BLACK_WHITE_MAX_BYTES, blackAndWhiteError, blackAndWhiteFilename } from '~/processing/black-and-white/image'
import type { BlackAndWhiteMode, BlackAndWhiteResult } from '~/processing/black-and-white/image'
import { BlackAndWhiteProcessor } from '~/processing/black-and-white/processor'
import type { ImageCompressionMimeType } from '~/processing/image-compression/types'

export function useBlackAndWhite() {
  const processor = new BlackAndWhiteProcessor()
  const file = shallowRef<File | null>(null)
  const metadata = shallowRef<{ width: number, height: number } | null>(null)
  const result = shallowRef<BlackAndWhiteResult | null>(null)
  const mode = ref<BlackAndWhiteMode>('grayscale')
  const threshold = ref(128)
  const mimeType = ref<ImageCompressionMimeType>('image/png')
  const originalUrl = ref('')
  const previewUrl = ref('')
  const reading = ref(false)
  const previewing = ref(false)
  const exporting = ref(false)
  const error = ref('')
  const notice = ref('')
  const webpSupported = ref(false)
  let previewFile: File | undefined
  let controller: AbortController | undefined
  let generation = 0
  let previewTimer: ReturnType<typeof setTimeout> | undefined
  let downloadTimer: ReturnType<typeof setTimeout> | undefined
  let downloadUrl = ''

  function releaseDownload() {
    clearTimeout(downloadTimer)
    if (downloadUrl) URL.revokeObjectURL(downloadUrl)
    downloadUrl = ''
  }

  function clearPreview() {
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = ''
  }

  function stop() {
    generation++
    clearTimeout(previewTimer)
    controller?.abort()
    controller = undefined
    processor.dispose()
    previewing.value = false
    exporting.value = false
  }

  function reset() {
    stop()
    releaseDownload()
    clearPreview()
    if (originalUrl.value) URL.revokeObjectURL(originalUrl.value)
    originalUrl.value = ''
    previewFile = undefined
    result.value = null
    file.value = null
    metadata.value = null
    reading.value = false
    error.value = ''
    notice.value = ''
  }

  async function updatePreview() {
    const original = file.value
    if (!original) return
    const token = generation
    const current = new AbortController()
    controller = current
    previewing.value = true
    error.value = ''
    try {
      const output = await processor.process({
        file: previewFile ?? original,
        mode: mode.value,
        threshold: threshold.value,
        mimeType: mimeType.value,
        preview: true,
        includeOriginal: !previewFile,
      }, { signal: current.signal })
      if (token !== generation || current.signal.aborted) return
      if (output.original) {
        metadata.value = { width: output.sourceWidth, height: output.sourceHeight }
        previewFile = new File([output.original], 'preview.png', { type: 'image/png' })
        originalUrl.value = URL.createObjectURL(output.original)
      }
      clearPreview()
      previewUrl.value = URL.createObjectURL(output.blob)
    }
    catch (cause) {
      if (token !== generation || current.signal.aborted) return
      error.value = blackAndWhiteError(cause)
      if (!previewFile) {
        file.value = null
        metadata.value = null
      }
    }
    finally {
      if (token === generation) {
        reading.value = false
        previewing.value = false
        controller = undefined
      }
    }
  }

  async function select(files: File[]) {
    const selected = files[0]
    if (!selected) return
    reset()
    mode.value = 'grayscale'
    threshold.value = 128
    file.value = selected
    reading.value = true
    await updatePreview()
  }

  function invalid(selection: { code: 'type' | 'size' | 'count' }) {
    reset()
    error.value = { count: 'one', size: 'tooLarge', type: 'invalid' }[selection.code]
  }

  function schedulePreview() {
    if (!file.value || reading.value) return
    stop()
    clearPreview()
    releaseDownload()
    result.value = null
    error.value = ''
    notice.value = ''
    previewing.value = true
    previewTimer = setTimeout(() => void updatePreview(), 100)
  }

  watch([mode, threshold, mimeType], schedulePreview, { flush: 'sync' })

  async function download() {
    const original = file.value
    if (!original || !metadata.value || previewing.value || reading.value || exporting.value) return
    const token = generation
    const current = new AbortController()
    controller = current
    exporting.value = true
    error.value = ''
    notice.value = ''
    try {
      if (!result.value) {
        const output = await processor.process({
          file: original, mode: mode.value, threshold: threshold.value, mimeType: mimeType.value, preview: false,
        }, { signal: current.signal })
        if (token !== generation || current.signal.aborted) return
        result.value = output
      }
      releaseDownload()
      downloadUrl = URL.createObjectURL(result.value.blob)
      const link = document.createElement('a')
      link.href = downloadUrl
      link.download = blackAndWhiteFilename(original.name, result.value.mimeType)
      document.body.append(link)
      try { link.click() }
      finally { link.remove() }
      downloadTimer = setTimeout(releaseDownload, 60_000)
      notice.value = 'ready'
    }
    catch (cause) {
      if (token !== generation || current.signal.aborted) return
      error.value = result.value ? 'downloadFailed' : blackAndWhiteError(cause)
    }
    finally {
      if (token === generation) {
        exporting.value = false
        controller = undefined
      }
    }
  }

  function cancel() {
    stop()
    notice.value = 'cancelled'
  }

  onMounted(() => {
    const probe = document.createElement('canvas')
    probe.width = 1
    probe.height = 1
    probe.toBlob((blob) => {
      webpSupported.value = blob?.type === 'image/webp'
      probe.width = 0
      probe.height = 0
    }, 'image/webp')
  })
  onBeforeUnmount(reset)

  return {
    file, metadata, result, mode, threshold, mimeType, originalUrl, previewUrl,
    reading, previewing, exporting, error, notice, webpSupported,
    maxBytes: BLACK_WHITE_MAX_BYTES, select, invalid, reset, updatePreview, download, cancel,
  }
}
