import { applyRedactions, validateRedactedText } from '~/processing/redaction/engine'
import { defaultRedactionOptions, type ManualRange, type RedactionMatch } from '~/processing/redaction/types'
import { runTextRedaction } from '~/processing/redaction/task'
import { assertRange, publicRedactionError, RedactionError } from '~/processing/redaction/validation'

export function useTextRedaction() {
  const input = ref('')
  const options = ref(defaultRedactionOptions())
  const matches = shallowRef<RedactionMatch[]>([])
  const output = ref<string | null>(null)
  const errorKey = ref('')
  const processing = ref(false)
  const copied = ref(false)
  let manualRanges: ManualRange[] = []
  let controller: AbortController | undefined
  let debounce: ReturnType<typeof setTimeout> | undefined
  let copyTimer: ReturnType<typeof setTimeout> | undefined
  let generation = 0

  function invalidate() {
    generation++
    controller?.abort()
    controller = undefined
    clearTimeout(debounce)
    clearTimeout(copyTimer)
    output.value = null
    copied.value = false
    errorKey.value = ''
    processing.value = false
  }

  async function refresh() {
    const decisions = Object.fromEntries(matches.value.map(match => [match.id, match.decision]))
    invalidate()
    if (!input.value) { matches.value = []; return }
    const token = generation
    const current = new AbortController()
    controller = current
    processing.value = true
    try {
      if (!options.value.detectionTypes.length && !manualRanges.length) throw new RedactionError('noTypes')
      const result = await runTextRedaction({ kind: 'text', text: input.value, options: { ...options.value, detectionTypes: [...options.value.detectionTypes] }, manualRanges: [...manualRanges], decisions }, { signal: current.signal })
      if (token !== generation || current.signal.aborted) return
      matches.value = result.matches
      output.value = result.output
    }
    catch (cause) {
      if (token !== generation || current.signal.aborted) return
      errorKey.value = publicRedactionError(cause)
      matches.value = []
    }
    finally { if (token === generation) { processing.value = false; controller = undefined } }
  }

  function schedule() {
    invalidate()
    if (input.value) debounce = setTimeout(() => { void refresh() }, 300)
  }

  watch(input, () => { manualRanges = []; matches.value = []; schedule() }, { flush: 'sync' })
  watch(options, schedule, { flush: 'sync' })

  function updateMatches(next: RedactionMatch[]) {
    matches.value = next
    clearTimeout(copyTimer)
    copied.value = false
    // A short result can update synchronously; large text uses the same Worker path.
    if (input.value.length < 40_000) {
      try {
        const value = applyRedactions(input.value, next, options.value)
        validateRedactedText(input.value, value, next, options.value)
        output.value = value
        errorKey.value = ''
      }
      catch (cause) { output.value = null; errorKey.value = publicRedactionError(cause) }
    }
    else void refresh()
  }

  function addManual(start: number, end: number) {
    try {
      assertRange(input.value, start, end)
      manualRanges.push({ start, end })
      void refresh()
    }
    catch { errorKey.value = 'invalidRange' }
  }

  async function copyResult() {
    if (output.value === null || processing.value) return
    const value = output.value, token = generation
    try {
      await navigator.clipboard.writeText(value)
      // Review decisions can change output without starting a new detection job.
      // Clipboard feedback belongs only to the value that was actually copied.
      if (generation !== token || output.value !== value) return
      clearTimeout(copyTimer)
      copied.value = true
      copyTimer = setTimeout(() => { copied.value = false }, 2000)
    }
    catch { if (generation === token && output.value === value) errorKey.value = 'copyFailed' }
  }

  function clear(all = false) {
    invalidate()
    input.value = ''
    matches.value = []
    manualRanges = []
    if (all) options.value = defaultRedactionOptions()
  }

  function cancel() { invalidate(); matches.value = []; errorKey.value = input.value ? 'cancelled' : '' }
  onBeforeUnmount(invalidate)
  return { input, options, matches, output, errorKey, processing, copied, refresh, updateMatches, addManual, copyResult, clear, cancel }
}
