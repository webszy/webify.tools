import { conversionError, type ConversionFile } from '~/processing/pdf-image/shared'

export function usePdfImageOutput() {
  const result = shallowRef<(Omit<ConversionFile, 'blob'> & { url: string, bytes: number }) | null>(null)
  const progress = ref({ done: 0, total: 0 })
  const busy = ref(false)
  const cancelled = ref(false)
  const exportError = ref<ReturnType<typeof conversionError> | ''>('')
  let controller: AbortController | undefined

  function clearOutput() {
    if (result.value) URL.revokeObjectURL(result.value.url)
    result.value = null
    cancelled.value = false
    exportError.value = ''
  }

  async function runOutput(task: (signal: AbortSignal, report: (done: number, total: number) => void) => Promise<ConversionFile>) {
    if (controller) return
    clearOutput()
    const current = new AbortController()
    controller = current
    busy.value = true
    progress.value = { done: 0, total: 0 }
    try {
      const { blob, ...output } = await task(current.signal, (done, total) => {
        if (!current.signal.aborted) progress.value = { done, total }
      })
      if (!current.signal.aborted) {
        result.value = { ...output, url: URL.createObjectURL(blob), bytes: blob.size }
      }
    }
    catch (cause) {
      if (!current.signal.aborted) exportError.value = conversionError(cause)
    }
    finally {
      controller = undefined
      busy.value = false
    }
  }

  function cancelOutput() {
    controller?.abort()
    cancelled.value = true
  }

  onBeforeUnmount(() => { controller?.abort(); clearOutput() })
  return { result, progress, busy, cancelled, exportError, clearOutput, runOutput, cancelOutput }
}
