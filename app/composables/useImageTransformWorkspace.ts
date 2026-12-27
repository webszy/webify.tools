import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import type { PreviewImage } from '~/components/image/types'
import type { TransformStatus } from '~/components/tools/TransformToolLayout.vue'
import { formatImageBytes, imageCompressionError, readCompressionImageMetadata } from '~/processing/image-compression/image'
import type { CompressionImageMetadata, ImageCompressionMimeType } from '~/processing/image-compression/types'

type Settings =
  | { kind: 'metadata' }
  | { kind: 'resize', width: number | null, height: number | null }
  | { kind: 'convert', mimeType: ImageCompressionMimeType }

type Execution = CompressionImageMetadata & { id: number, inputRevision: number }

// Resize, Convert and Remove Metadata share the same single-file picker, decoder, preview and processor.
export function useImageTransformWorkspace(
  settings: () => Settings,
  dimensions?: { apply: (info: CompressionImageMetadata) => void, reset: () => void },
) {
  const { t } = useI18n()
  const { mode, isAgentMode } = useAgentMode()
  const file = shallowRef<File | null>(null)
  const metadata = shallowRef<CompressionImageMetadata | null>(null)
  const previewUrl = ref('')
  const previewOpen = ref(false)
  const reading = ref(false)
  const error = ref('')
  const inputError = ref<AgentErrorCode>()
  const mounted = ref(false)
  const inputRevision = ref(0)
  const execution = shallowRef<Execution>()
  const invalidated = ref<'stale' | 'cancelled'>()
  const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
  const output = useImageTransformOutput()
  const { result, processing, outputError, outputNotice } = output
  const localizedOutputItems = computed(() => output.outputPreviewItems.value.map(item => ({ ...item, alt: t('common.processedImage') })))
  let controller: AbortController | undefined

  const parameters = computed(settings)
  const effective = computed<CompressionImageMetadata | undefined>(() => {
    const info = metadata.value
    if (!info) return
    const options = parameters.value
    if (options.kind === 'metadata') return info
    if (options.kind === 'convert') return { ...info, mimeType: options.mimeType }
    if (options.width && options.height) return { width: options.width, height: options.height, mimeType: info.mimeType }
  })
  const current = computed(() => {
    const task = execution.value
    const expected = effective.value
    const image = result.value
    return !!(task && image && expected && task.inputRevision === inputRevision.value
      && task.width === expected.width && task.height === expected.height && task.mimeType === expected.mimeType
      && image.width === task.width && image.height === task.height && image.mimeType === task.mimeType
      && image.blob.type === task.mimeType && image.blob.size > 0)
  })
  const transformStatus = computed<TransformStatus>(() => processing.value ? 'processing' : current.value ? 'success' : metadata.value ? 'ready' : 'idle')
  const agentError = computed<AgentErrorCode | undefined>(() => {
    if (inputError.value) return inputError.value
    if (outputError.value) return result.value ? 'download_start_failed' : 'processing_failed'
    if (metadata.value && !effective.value) return 'invalid_input'
  })
  const agentState = computed<AgentToolState>(() => {
    if (!mounted.value) return 'mounting'
    if (reading.value) return 'reading'
    if (agentError.value) return 'error'
    if (processing.value) return 'processing'
    if (current.value) return 'completed'
    if (result.value) return 'stale'
    return invalidated.value ?? (metadata.value ? 'ready' : 'idle')
  })
  const applied = computed(() => {
    const task = execution.value
    if (task?.inputRevision !== inputRevision.value) return {}
    return {
      'data-agent-applied-width': task.width,
      'data-agent-applied-height': task.height,
      'data-agent-applied-format': task.mimeType,
    }
  })
  const resultBinding = computed(() => {
    const task = execution.value
    if (!task || agentState.value !== 'completed') return {}
    return {
      ...applied.value,
      'data-agent-input-revision': task.inputRevision,
      'data-agent-execution-id': task.id,
      'data-agent-outcome': ({ resize: 'resized', convert: 'converted', metadata: 'cleaned' })[parameters.value.kind],
    }
  })
  const workspaceBinding = computed(() => ({
    'data-agent-version': agentContractVersion,
    'data-agent-mode': mode.value,
    'data-agent-state': agentState.value,
    'data-agent-error': agentError.value,
    'data-agent-input-revision': inputRevision.value,
    'data-agent-input-type': metadata.value?.mimeType,
    'data-agent-input-width': metadata.value?.width,
    'data-agent-input-height': metadata.value?.height,
    'data-agent-execution-id': execution.value?.id ?? 0,
    'data-agent-execution-revision': execution.value?.inputRevision,
    'data-agent-effective-width': effective.value?.width,
    'data-agent-effective-height': effective.value?.height,
    'data-agent-effective-format': effective.value?.mimeType,
    ...applied.value,
    ...resultBinding.value,
  }))

  const formatLabel = computed(() => ({ 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' })[metadata.value?.mimeType ?? 'image/jpeg'])
  const previewItems = computed<PreviewImage[]>(() => previewUrl.value && file.value && metadata.value ? [{
    id: previewUrl.value,
    src: previewUrl.value,
    alt: t('common.originalPreview', { name: file.value.name }),
    label: file.value.name,
    meta: `${formatLabel.value} · ${metadata.value.width} × ${metadata.value.height} · ${formatImageBytes(file.value.size)}`,
  }] : [])

  watch(() => metadata.value ? file.value : null, (original, _previous, onCleanup) => {
    if (!original) return
    const url = URL.createObjectURL(original)
    previewUrl.value = url
    onCleanup(() => {
      previewOpen.value = false
      previewUrl.value = ''
      URL.revokeObjectURL(url)
    })
  }, { flush: 'sync' })

  function openPreview(event: MouseEvent) {
    if (!previewUrl.value) return
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    previewOpen.value = true
  }

  function reset() {
    output.resetOutput()
    invalidated.value = undefined
    inputRevision.value++
    controller?.abort()
    controller = undefined
    previewOpen.value = false
    file.value = null
    metadata.value = null
    dimensions?.reset()
    reading.value = false
    error.value = ''
    inputError.value = undefined
  }

  async function replaceImage() {
    reset()
    await nextTick()
    pickerArea.value?.querySelector('button')?.focus({ preventScroll: true })
  }

  async function selectImage(files: File[]) {
    const selected = files[0]
    if (!selected) return
    reset()
    const token = inputRevision.value
    const active = new AbortController()
    controller = active
    file.value = selected
    reading.value = true
    try {
      const info = await readCompressionImageMetadata(selected, active.signal)
      if (token !== inputRevision.value || active.signal.aborted) return
      metadata.value = info
      dimensions?.apply(info)
    }
    catch (cause) {
      if (token !== inputRevision.value || active.signal.aborted) return
      const failure = imageCompressionError(cause, 'Unable to read this image.')
      inputError.value = failure.code === 'unsupported-format' ? 'unsupported_format'
        : failure.code === 'invalid-input' ? 'invalid_input' : 'input_read_failed'
      error.value = failure.message
      file.value = null
      metadata.value = null
    }
    finally {
      if (token === inputRevision.value) {
        reading.value = false
        controller = undefined
      }
    }
  }

  function invalidSelection(selection: { code: 'type' | 'size' | 'count' }) {
    reset()
    inputError.value = selection.code === 'type' ? 'unsupported_format' : 'invalid_input'
    error.value = selection.code === 'count' ? 'Choose one image at a time.' : 'Unsupported image format. Choose a JPEG, PNG, or WebP.'
  }

  // Only normalized dimensions and MIME affect pixels. Toggling the ratio lock alone does not.
  watch([() => effective.value?.width, () => effective.value?.height, () => effective.value?.mimeType], () => {
    const changed = result.value || processing.value
    if (!changed && !outputError.value) return
    if (changed) invalidated.value = result.value ? 'stale' : 'cancelled'
    output.resetOutput()
    if (changed) outputNotice.value = 'Settings changed. Process again before downloading.'
  }, { flush: 'sync' })

  async function submit() {
    const options = effective.value
    if (!file.value || !options || reading.value || processing.value) return
    invalidated.value = undefined
    execution.value = { id: (execution.value?.id ?? 0) + 1, inputRevision: inputRevision.value, ...options }
    const { width, height, mimeType } = options
    const kind = parameters.value.kind
    if (kind === 'metadata') await output.runTransform({ kind, file: file.value })
    else if (kind === 'resize') await output.runTransform({ kind, file: file.value, width, height })
    else await output.runTransform({ kind, file: file.value, mimeType })
  }

  function cancelTransform() {
    if (!processing.value) return
    invalidated.value = 'cancelled'
    output.cancelTransform()
  }

  function downloadImage() {
    if (!current.value || processing.value) return
    outputError.value = ''
    output.downloadImage()
  }

  useAgentDocument(() => {
    mounted.value = false
    reset()
  })
  onMounted(() => { mounted.value = true })
  onBeforeUnmount(reset)

  return {
    workspaceBinding, resultBinding, isAgentMode, current, file, metadata, error, reading,
    previewUrl, previewOpen, previewItems, openPreview, formatLabel, localizedOutputItems, transformStatus,
    outputUrl: output.outputUrl, outputPreviewOpen: output.outputPreviewOpen, outputMeta: output.outputMeta,
    openOutputPreview: output.openOutputPreview, outputNotice, outputError, processing,
    selectImage, invalidSelection, replaceImage, submit, cancelTransform, downloadImage,
  }
}
