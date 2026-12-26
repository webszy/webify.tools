import { defaultRedactionOptions, type RedactionMatch } from '~/processing/redaction/types'
import { createRedactionWorker } from '~/processing/redaction/worker'
import { FileRedactionTask } from '~/processing/redaction/file-task'
import type { FileExportResult, FileScanResult } from '~/processing/redaction/file-adapters/types'
import { REDACTION_LIMITS, RedactionError, publicRedactionError } from '~/processing/redaction/validation'

export function useFileRedaction() {
  const file = shallowRef<File | null>(null)
  const options = ref(defaultRedactionOptions())
  const matches = shallowRef<RedactionMatch[]>([])
  const scanResult = shallowRef<FileScanResult | null>(null)
  const result = shallowRef<FileExportResult | null>(null)
  const processing = ref(false)
  const stage = ref<'scan' | 'apply'>('scan')
  const errorKey = ref('')
  const confirmed = ref(false)
  const task = new FileRedactionTask(createRedactionWorker)
  let generation = 0, downloadUrl = ''
  let controller: AbortController | undefined
  let downloadTimer: ReturnType<typeof setTimeout> | undefined
  const outputFormat = computed(() => result.value?.outputFormat ?? scanResult.value?.outputFormat ?? (file.value?.name.toLowerCase().endsWith('.doc') ? 'docx' : file.value?.name.split('.').pop()?.toLowerCase() ?? ''))
  const outputName = computed(() => file.value ? `${file.value.name.slice(0, file.value.name.lastIndexOf('.'))}.redacted.${outputFormat.value}` : '')
  function releaseDownload() { if (downloadUrl) URL.revokeObjectURL(downloadUrl); downloadUrl = ''; clearTimeout(downloadTimer) }
  function invalidate() {
    generation++; controller?.abort(); controller = undefined; task.dispose(); processing.value = false
    scanResult.value = null; result.value = null; matches.value = []; confirmed.value = false; errorKey.value = ''; releaseDownload()
  }
  watch(() => options.value.detectionTypes.join(','), invalidate, { flush: 'sync' })
  function clearExport() {
    if (processing.value && stage.value === 'apply') {
      invalidate()
      return
    }
    result.value = null
    errorKey.value = ''
    releaseDownload()
  }
  watch([() => options.value.style, () => options.value.replacement, confirmed], clearExport, { flush: 'sync' })
  function select(selected: File) {
    if (!selected.size || selected.size > REDACTION_LIMITS.fileBytes) throw new RedactionError(selected.size ? 'tooLarge' : 'invalidFile')
    invalidate(); file.value = selected
  }
  function rejectSelection(code: string) { invalidate(); errorKey.value = code }
  function snapshotOptions() { return { ...options.value, detectionTypes: [...options.value.detectionTypes] } }
  async function scan() {
    if (!file.value || processing.value) return
    invalidate()
    if (!options.value.detectionTypes.length) { errorKey.value = 'noTypes'; return }
    const token = generation, current = new AbortController()
    controller = current; processing.value = true; stage.value = 'scan'
    try {
      const scanned = await task.scan(file.value, snapshotOptions(), { signal: current.signal })
      if (token !== generation || current.signal.aborted) return
      scanResult.value = scanned; matches.value = scanned.matches
    }
    catch (cause) { if (token === generation && !current.signal.aborted) errorKey.value = publicRedactionError(cause) }
    finally { if (token === generation) { processing.value = false; controller = undefined } }
  }
  function updateMatches(next: RedactionMatch[]) {
    matches.value = next
    clearExport()
  }
  async function apply() {
    if (!scanResult.value || processing.value || (scanResult.value.confirmation && !confirmed.value)) return
    releaseDownload(); result.value = null; errorKey.value = ''
    const token = ++generation, current = new AbortController()
    controller = current; processing.value = true; stage.value = 'apply'
    try {
      const output = await task.apply(Object.fromEntries(matches.value.map(match => [match.id, match.decision])), snapshotOptions(), confirmed.value, { signal: current.signal })
      if (token !== generation || current.signal.aborted) return
      result.value = output
    }
    catch (cause) {
      if (token === generation && !current.signal.aborted) {
        // The task disposes its worker after an error. Do not offer Apply against
        // a review whose parsed document no longer exists after settings change.
        scanResult.value = null; matches.value = []; confirmed.value = false
        errorKey.value = publicRedactionError(cause)
      }
    }
    finally { if (token === generation) { processing.value = false; controller = undefined } }
  }
  function download() {
    if (!result.value || processing.value || (scanResult.value?.confirmation && !confirmed.value)) return
    try {
      if (!downloadUrl) downloadUrl = URL.createObjectURL(new Blob([result.value.bytes.slice().buffer as ArrayBuffer], { type: result.value.mime }))
      const link = document.createElement('a')
      link.href = downloadUrl; link.download = outputName.value; link.click()
      clearTimeout(downloadTimer); downloadTimer = setTimeout(releaseDownload, 60_000)
    }
    catch { errorKey.value = 'downloadFailed' }
  }
  function reset(all = false) { invalidate(); file.value = null; if (all) options.value = defaultRedactionOptions() }
  function cancel() { invalidate(); errorKey.value = 'cancelled' }
  onBeforeUnmount(invalidate)
  return { file, options, matches, scanResult, result, processing, stage, errorKey, confirmed, outputFormat, outputName, select, rejectSelection, scan, apply, updateMatches, download, reset, cancel }
}
