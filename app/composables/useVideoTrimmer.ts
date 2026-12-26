import { readDeviceHints, videoByteLimit } from '~/processing/video-mute/limits'
import { detectVideoContainer } from '~/processing/video-mute/inspect'
import { trimmedFilename } from '~/processing/video-trimmer/commands'
import { createTrimEngine, inspectTrimSource, trimCapabilities, trimFailure, trimVideo } from '~/processing/video-trimmer/processor'
import { retainedSegments, segmentsDuration, type SelectionMode, type TimeRange, type TrimAction, type TrimMode } from '~/processing/video-trimmer/range'
import { VideoTrimError, type TrimCapabilities, type TrimEngine, type TrimErrorCode, type TrimSource, type TrimStage } from '~/processing/video-trimmer/types'

interface TrimExecution { id: number, inputRevision: number, range: TimeRange, action: TrimAction, mode: TrimMode }
interface TrimResult { file: File, url: string, name: string, summary: TrimSource, segments: TimeRange[], mode: TrimMode, key: string, task: TrimExecution }
export function useVideoTrimmer() {
  const file = shallowRef<File | null>(null)
  const source = shallowRef<TrimSource | null>(null)
  const capabilities = shallowRef<TrimCapabilities | null>(null)
  const result = shallowRef<TrimResult | null>(null)
  const inputRevision = ref(0)
  const execution = shallowRef<TrimExecution>()
  const phase = ref<'idle' | 'loading-engine' | 'ready' | 'processing' | 'completed' | 'error' | 'cancelled'>('idle')
  const stage = ref<TrimStage>('reading')
  const error = ref<TrimErrorCode | null>(null)
  const busy = ref(false)
  const byteLimit = ref(videoByteLimit({}))
  const range = ref<TimeRange>({ start: 0, end: 1 })
  const selectionMode = ref<SelectionMode>('free')
  const fixedDuration = ref(5000)
  const action = ref<TrimAction>('keep')
  const mode = ref<TrimMode>('fast')
  let engine: TrimEngine | undefined
  let controller: AbortController | undefined
  let generation = 0
  const duration = computed(() => source.value?.durationMs ?? 0)
  const segments = computed(() => retainedSegments(range.value, duration.value, action.value))
  const expectedDuration = computed(() => segmentsDuration(segments.value))
  const exportKey = computed(() => JSON.stringify([range.value, action.value, mode.value]))
  const stale = useStaleResult(result, output => output.key !== exportKey.value
    || output.task !== execution.value || output.task.inputRevision !== inputRevision.value)
  const validResult = computed(() => !!result.value && !stale.value && phase.value === 'completed' && !busy.value && !error.value)
  const canTrim = computed(() => Boolean(file.value && source.value && expectedDuration.value > 0 && !busy.value
    && (mode.value !== 'precise' || capabilities.value?.precise) && (action.value !== 'remove' || mode.value === 'precise')))

  function stopEngine() { engine?.terminate(); engine = undefined }
  function clearResult() {
    if (result.value) URL.revokeObjectURL(result.value.url)
    result.value = null
  }
  function invalidate() {
    generation++
    controller?.abort()
    controller = undefined
    if (busy.value) stopEngine()
    busy.value = false
  }
  function cancel() {
    invalidate()
    phase.value = 'cancelled'
    error.value = null
  }
  // Even a transient change during an export must invalidate its pending callbacks.
  watch(exportKey, () => {
    if (busy.value && execution.value?.inputRevision === inputRevision.value) cancel()
  }, { flush: 'sync' })
  function reset() {
    invalidate()
    inputRevision.value++
    stopEngine()
    clearResult()
    file.value = null
    source.value = null
    capabilities.value = null
    phase.value = 'idle'
    error.value = null
    range.value = { start: 0, end: 1 }
    selectionMode.value = 'free'
    fixedDuration.value = 5000
    action.value = 'keep'
    mode.value = 'fast'
  }
  async function readyEngine(id: number, signal: AbortSignal): Promise<TrimEngine> {
    if (!engine) engine = createTrimEngine()
    const current = engine
    if (!current.loaded) {
      stage.value = 'loading'
      phase.value = 'loading-engine'
      await current.load(signal)
      if (id !== generation || signal.aborted) throw new VideoTrimError('cancelled')
      const supported = await trimCapabilities(current, { signal })
      if (id !== generation || signal.aborted) throw new VideoTrimError('cancelled')
      capabilities.value = supported
    }
    if (id !== generation || signal.aborted) throw new VideoTrimError('cancelled')
    return current
  }
  async function select(selected: File) {
    invalidate()
    inputRevision.value++
    clearResult()
    file.value = selected
    source.value = null
    error.value = null
    phase.value = 'processing'
    stage.value = 'reading'
    selectionMode.value = 'free'
    action.value = 'keep'
    mode.value = 'fast'
    const id = ++generation
    const currentController = new AbortController()
    controller = currentController
    busy.value = true
    try {
      if (!selected.size) throw new VideoTrimError('empty')
      if (selected.size > byteLimit.value) throw new VideoTrimError('too-large')
      const container = await detectVideoContainer(selected)
      if (id !== generation) return
      if (container !== 'MP4' && container !== 'WebM') throw new VideoTrimError('unsupported')
      const currentEngine = await readyEngine(id, currentController.signal)
      const inspected = await inspectTrimSource(selected, currentEngine, {
        signal: currentController.signal,
        onStage(value) { if (id === generation) { stage.value = value; phase.value = 'processing' } },
      })
      if (id !== generation) return
      source.value = inspected
      range.value = { start: 0, end: inspected.durationMs }
      fixedDuration.value = Math.min(5000, inspected.durationMs)
      phase.value = 'ready'
    }
    catch (cause) {
      if (id !== generation) return
      error.value = trimFailure(cause, 'corrupt').code
      phase.value = error.value === 'cancelled' ? 'cancelled' : 'error'
      stopEngine()
    }
    finally {
      if (id === generation) { busy.value = false; controller = undefined }
    }
  }
  async function process() {
    if (!canTrim.value || !file.value || !source.value) return
    const selected = file.value
    const inspected = source.value
    const options = { range: { ...range.value }, action: action.value, mode: mode.value }
    const key = exportKey.value
    clearResult()
    const task = { id: (execution.value?.id ?? 0) + 1, inputRevision: inputRevision.value, ...options }
    execution.value = task
    error.value = null
    const id = ++generation
    const currentController = new AbortController()
    controller = currentController
    busy.value = true
    stage.value = 'exporting'
    phase.value = 'processing'
    try {
      const currentEngine = await readyEngine(id, currentController.signal)
      if (options.mode === 'precise' && !capabilities.value?.precise) throw new VideoTrimError('encoder')
      const output = await trimVideo(selected, inspected, options, currentEngine, {
        signal: currentController.signal,
        onStage(value) { if (id === generation) { stage.value = value; phase.value = 'processing' } },
      })
      if (id !== generation || selected !== file.value || key !== exportKey.value) return
      const container = output.summary.container
      const name = trimmedFilename(selected.name, container)
      const outputFile = new File([output.bytes as Uint8Array<ArrayBuffer>], name, { type: container === 'mp4' ? 'video/mp4' : 'video/webm' })
      result.value = { file: outputFile, url: URL.createObjectURL(outputFile), name, summary: output.summary, segments: output.segments, mode: output.mode, key, task }
      phase.value = 'completed'
    }
    catch (cause) {
      if (id !== generation) return
      error.value = trimFailure(cause, 'processing').code
      phase.value = error.value === 'cancelled' ? 'cancelled' : 'error'
      stopEngine()
    }
    finally {
      if (id === generation) { busy.value = false; controller = undefined }
    }
  }
  function download() {
    if (!result.value || !validResult.value) return
    const anchor = document.createElement('a')
    anchor.href = result.value.url
    anchor.download = result.value.name
    document.body.append(anchor)
    try { anchor.click() }
    finally { anchor.remove() }
  }
  function retry() { if (file.value) void select(file.value) }
  onMounted(() => { byteLimit.value = videoByteLimit(readDeviceHints()) })
  onBeforeUnmount(reset)
  return { file, source, capabilities, result, phase, stage, error, busy, byteLimit, range, selectionMode, fixedDuration, action, mode, duration, segments, expectedDuration, stale, validResult, inputRevision, execution, canTrim, select, cancel, reset, process, download, retry }
}
