import { DocumentMetadataTask } from '~/processing/document-metadata/task'
import { METADATA_LIMITS, publicMetadataError, type InspectionResult, type MetadataErrorCode, type RemovalResult } from '~/processing/document-metadata/types'

export function useDocumentMetadata() {
  const file = shallowRef<File | null>(null)
  const inspection = shallowRef<InspectionResult | null>(null)
  const result = shallowRef<RemovalResult | null>(null)
  const processing = ref(false)
  const stage = ref<'inspecting' | 'removing' | 'verifying'>('inspecting')
  const errorKey = ref<MetadataErrorCode | ''>('')
  const task = new DocumentMetadataTask()
  let generation = 0
  let controller: AbortController | undefined
  let downloadUrl = ''
  let downloadTimer: ReturnType<typeof setTimeout> | undefined
  const outputName = computed(() => {
    if (!file.value || !result.value) return ''
    return `${file.value.name.slice(0, file.value.name.lastIndexOf('.'))}-cleaned.${result.value.format}`
  })

  function releaseDownload() {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl)
    downloadUrl = ''
    clearTimeout(downloadTimer)
  }

  function stop() {
    generation++
    controller?.abort()
    controller = undefined
    task.dispose()
    processing.value = false
  }

  function reset() {
    stop()
    releaseDownload()
    file.value = null
    inspection.value = null
    result.value = null
    errorKey.value = ''
  }

  function rejectSelection(code: MetadataErrorCode) {
    reset()
    errorKey.value = code
  }

  async function run(kind: 'inspect' | 'remove') {
    if (!file.value || processing.value) return
    releaseDownload()
    result.value = null
    errorKey.value = ''
    const token = ++generation
    const current = new AbortController()
    controller = current
    stage.value = kind === 'inspect' ? 'inspecting' : 'removing'
    processing.value = true
    try {
      const output = await task.run({ kind, file: file.value }, {
        signal: current.signal,
        onProgress: (progress) => {
          if (token === generation && !current.signal.aborted && progress.stage === 'verifying') stage.value = 'verifying'
        },
      })
      if (token !== generation || current.signal.aborted) return
      if (kind === 'inspect') inspection.value = output
      else if ('bytes' in output) result.value = output
      else errorKey.value = 'failed'
    }
    catch (cause) {
      if (token === generation && !current.signal.aborted) errorKey.value = publicMetadataError(cause)
    }
    finally {
      if (token === generation) {
        processing.value = false
        controller = undefined
      }
    }
  }

  async function select(selected: File) {
    reset()
    file.value = selected
    if (!selected.size || selected.size > METADATA_LIMITS.fileBytes) {
      errorKey.value = selected.size ? 'tooLarge' : 'empty'
      return
    }
    await run('inspect')
  }

  function cancel() {
    stop()
    errorKey.value = 'cancelled'
  }

  function download() {
    if (!result.value?.verified || processing.value) return
    try {
      if (!downloadUrl) downloadUrl = URL.createObjectURL(new Blob([result.value.bytes.slice().buffer as ArrayBuffer], { type: result.value.mime }))
      const anchor = document.createElement('a')
      anchor.href = downloadUrl
      anchor.download = outputName.value
      anchor.click()
      clearTimeout(downloadTimer)
      downloadTimer = setTimeout(releaseDownload, 60_000)
    }
    catch { errorKey.value = 'downloadFailed' }
  }

  onBeforeUnmount(reset)
  return { file, inspection, result, processing, stage, errorKey, outputName, select, rejectSelection, reset, cancel, download, inspect: () => run('inspect'), remove: () => run('remove') }
}
