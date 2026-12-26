import { fieldJson, resolveField, validFields } from '~/processing/document-field-extractor/match'
import { FieldExtractorTask, publicError } from '~/processing/document-field-extractor/task'
import type { DocumentInfo, ErrorKey, FieldConfig, FieldResult } from '~/processing/document-field-extractor/types'

export function useDocumentFieldExtractor() {
  const file = shallowRef<File | null>(null)
  const info = shallowRef<DocumentInfo | null>(null)
  const results = shallowRef<FieldResult[]>([])
  const choices = ref(new Map<number, number>())
  const stage = ref<'reading' | 'matching' | ''>('')
  const error = ref<ErrorKey | ''>('')
  const copied = ref(false)
  const reviewed = computed(() => results.value.map((result, index) => resolveField(result, choices.value.get(index))))
  const json = computed(() => fieldJson(reviewed.value))
  let task: FieldExtractorTask | undefined
  let controller: AbortController | undefined
  let downloadTimer: ReturnType<typeof setTimeout> | undefined
  let downloadUrl = ''
  let revision = 0

  function releaseDownload() {
    clearTimeout(downloadTimer)
    if (downloadUrl) URL.revokeObjectURL(downloadUrl)
    downloadUrl = ''
  }

  function clearResults() {
    revision++
    releaseDownload()
    results.value = []
    choices.value.clear()
    copied.value = false
    error.value = ''
  }

  function reset() {
    controller?.abort()
    controller = undefined
    task?.dispose()
    task = undefined
    file.value = null
    info.value = null
    stage.value = ''
    clearResults()
  }

  async function select(selected: File) {
    reset()
    file.value = selected
    stage.value = 'reading'
    const current = new AbortController()
    controller = current
    try {
      task = new FieldExtractorTask()
      const opened = await task.open(selected, current.signal)
      if (controller === current) info.value = opened
    }
    catch (cause) {
      if (controller !== current) return
      reset()
      error.value = publicError(cause)
    }
    finally {
      if (controller === current) {
        controller = undefined
        stage.value = ''
      }
    }
  }

  async function extract(fields: FieldConfig[]) {
    if (!task || stage.value || !info.value) return
    clearResults()
    if (!validFields(fields)) {
      error.value = 'invalidFields'
      return
    }
    const current = new AbortController()
    controller = current
    stage.value = 'matching'
    const submitted = revision
    try {
      const output = await task.match(fields, current.signal)
      if (controller === current && submitted === revision) results.value = output
    }
    catch (cause) {
      if (controller !== current) return
      const key = publicError(cause)
      if (key === 'timeout' || key === 'failed') reset()
      error.value = key
    }
    finally {
      if (controller === current) {
        controller = undefined
        stage.value = ''
      }
    }
  }

  function choose(field: number, value: string) {
    revision++
    releaseDownload()
    copied.value = false
    error.value = ''
    if (value === '') choices.value.delete(field)
    else choices.value.set(field, Number(value))
  }

  async function copy() {
    if (json.value === null) return
    error.value = ''
    const current = revision
    try {
      await navigator.clipboard.writeText(json.value)
      if (revision === current) copied.value = true
    }
    catch {
      if (revision === current) error.value = 'clipboard'
    }
  }

  function download() {
    if (!json.value || !file.value) return
    try {
      error.value = ''
      if (!downloadUrl) downloadUrl = URL.createObjectURL(new Blob([json.value], { type: 'application/json;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = downloadUrl
      link.download = `${file.value.name.replace(/\.[^.]+$/, '').slice(0, 160)}-fields.json`
      link.click()
      clearTimeout(downloadTimer)
      downloadTimer = setTimeout(releaseDownload, 60_000)
    }
    catch { error.value = 'download' }
  }

  onBeforeUnmount(reset)
  return { file, info, results, choices, reviewed, json, stage, error, copied, select, reset, clearResults, extract, choose, copy, download }
}
