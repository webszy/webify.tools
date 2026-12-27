import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import { BLACK_WHITE_MAX_BYTES, BLACK_WHITE_THRESHOLD, blackAndWhiteError, blackAndWhiteFilename } from '~/processing/black-and-white/image'
import type { BlackAndWhiteMode, BlackAndWhiteResult } from '~/processing/black-and-white/image'
import { BlackAndWhiteProcessor } from '~/processing/black-and-white/processor'
import type { ImageCompressionMimeType } from '~/processing/image-compression/types'

export function useBlackAndWhite() {
  const { mode: pageMode, isAgentMode } = useAgentMode()
  const processor = new BlackAndWhiteProcessor()
  const file = shallowRef<File | null>(null)
  const metadata = shallowRef<{ width: number, height: number, mimeType: ImageCompressionMimeType } | null>(null)
  const result = shallowRef<BlackAndWhiteResult | null>(null)
  const mode = ref<BlackAndWhiteMode>('grayscale')
  const threshold = ref<number>(BLACK_WHITE_THRESHOLD.default)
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
  const generation = ref(0)
  let previewTimer: ReturnType<typeof setTimeout> | undefined
  let downloadTimer: ReturnType<typeof setTimeout> | undefined
  let downloadUrl = ''

  const mounted = ref(false)
  const inputRevision = ref(0)
  const execution = shallowRef<{
    id: number, revision: number, generation: number, preview: boolean,
    mode: BlackAndWhiteMode, threshold: number, mimeType: ImageCompressionMimeType
  }>()

  // Count actual starts, not edits. A burst of range events may share a single preview.
  function begin(preview: boolean) {
    const settings = { mode: mode.value, threshold: threshold.value, mimeType: mimeType.value, preview }
    execution.value = { ...settings, id: (execution.value?.id ?? 0) + 1, revision: inputRevision.value, generation: generation.value }
    return settings
  }

  const currentTask = computed(() => {
    const task = execution.value
    if (task && task.generation === generation.value && task.revision === inputRevision.value
      && task.mode === mode.value && task.mimeType === mimeType.value && (task.mode !== 'binary' || task.threshold === threshold.value)) return task
  })
  const validFile = computed(() => {
    const output = result.value
    const task = currentTask.value
    return !!(output && task && !task.preview && metadata.value
      && output.width === metadata.value.width && output.height === metadata.value.height
      && output.mimeType === task.mimeType && output.blob.type === output.mimeType && output.blob.size)
  })
  const agentError = computed<AgentErrorCode | undefined>(() => {
    if (!error.value) return
    if (error.value === 'downloadFailed') return 'download_start_failed'
    if (error.value === 'animated' || error.value === 'unsupported') return 'unsupported_format'
    if (['invalid', 'one', 'tooLarge'].includes(error.value)) return 'invalid_input'
    return metadata.value ? 'processing_failed' : 'input_read_failed'
  })
  const state = computed<AgentToolState>(() => {
    if (!mounted.value) return 'mounting'
    if (reading.value) return 'reading'
    if (agentError.value) return 'error'
    if (previewing.value || exporting.value) return 'processing'
    if (notice.value === 'cancelled') return 'cancelled'
    if (validFile.value && notice.value === 'ready') return 'completed'
    if (currentTask.value?.preview && previewUrl.value) return 'ready'
    return file.value ? 'stale' : 'idle'
  })
  const applied = computed(() => {
    const task = currentTask.value
    if (!task || !['ready', 'completed'].includes(state.value)) return {}
    return {
      'data-agent-input-revision': task.revision,
      'data-agent-execution-id': task.id,
      'data-agent-applied-mode': task.mode,
      'data-agent-applied-threshold': task.mode === 'binary' ? task.threshold : undefined,
      'data-agent-applied-format': task.mimeType,
    }
  })
  const resultBinding = computed(() => state.value === 'completed' ? {
    ...applied.value,
    'data-agent-applied-width': result.value?.width,
    'data-agent-applied-height': result.value?.height,
    'data-agent-outcome': 'generated',
  } : {})
  const workspaceBinding = computed(() => ({
    'data-agent-version': agentContractVersion,
    'data-agent-mode': pageMode.value,
    'data-agent-state': state.value,
    'data-agent-error': agentError.value,
    'data-agent-input-revision': inputRevision.value,
    'data-agent-input-type': metadata.value?.mimeType,
    'data-agent-input-width': metadata.value?.width,
    'data-agent-input-height': metadata.value?.height,
    'data-agent-execution-id': execution.value?.id ?? 0,
    'data-agent-execution-revision': execution.value?.revision,
    'data-agent-effective-mode': mode.value,
    'data-agent-effective-threshold': mode.value === 'binary' ? threshold.value : undefined,
    'data-agent-effective-format': mimeType.value,
    'data-agent-preview-state': previewing.value ? 'updating' : previewUrl.value ? 'ready' : undefined,
    ...applied.value,
    ...resultBinding.value,
  }))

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
    generation.value++
    clearTimeout(previewTimer)
    controller?.abort()
    controller = undefined
    processor.dispose()
    previewing.value = false
    exporting.value = false
  }

  function reset() {
    inputRevision.value++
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
    const token = generation.value
    const current = new AbortController()
    controller = current
    previewing.value = true
    error.value = ''
    try {
      const output = await processor.process({
        file: previewFile ?? original,
        ...begin(true),
        includeOriginal: !previewFile,
      }, { signal: current.signal })
      if (token !== generation.value || current.signal.aborted) return
      if (output.original) {
        metadata.value = { width: output.sourceWidth, height: output.sourceHeight, mimeType: output.sourceType }
        previewFile = new File([output.original], 'preview.png', { type: 'image/png' })
        originalUrl.value = URL.createObjectURL(output.original)
      }
      clearPreview()
      previewUrl.value = URL.createObjectURL(output.blob)
    }
    catch (cause) {
      if (token !== generation.value || current.signal.aborted) return
      error.value = blackAndWhiteError(cause)
      if (!previewFile) {
        file.value = null
        metadata.value = null
      }
    }
    finally {
      if (token === generation.value) {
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
    threshold.value = BLACK_WHITE_THRESHOLD.default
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
    if (isAgentMode.value && state.value !== 'ready') return
    const token = generation.value
    const current = new AbortController()
    controller = current
    exporting.value = true
    error.value = ''
    notice.value = ''
    try {
      if (!validFile.value) {
        result.value = null
        const output = await processor.process({
          file: original, ...begin(false),
        }, { signal: current.signal })
        if (token !== generation.value || current.signal.aborted) return
        result.value = output
      }
      if (!validFile.value || !result.value) {
        result.value = null
        error.value = 'failed'
        return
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
      if (token !== generation.value || current.signal.aborted) return
      error.value = result.value ? 'downloadFailed' : blackAndWhiteError(cause)
    }
    finally {
      if (token === generation.value) {
        exporting.value = false
        controller = undefined
      }
    }
  }

  function cancel() {
    stop()
    notice.value = 'cancelled'
  }

  useAgentDocument(() => {
    mounted.value = false
    reset()
  })
  onMounted(() => {
    mounted.value = true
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
    workspaceBinding, resultBinding, isAgentMode, state,
    file, metadata, result, mode, threshold, mimeType, originalUrl, previewUrl,
    reading, previewing, exporting, error, notice, webpSupported,
    maxBytes: BLACK_WHITE_MAX_BYTES, select, invalid, reset, updatePreview, download, cancel,
  }
}
