import { useOfflineAvailability } from '~/composables/useOfflineAvailability'
import { isSupportedVideoSelection } from '~/processing/video-mute/accept'
import { readDeviceHints, videoByteLimit, MOBILE_VIDEO_BYTE_LIMIT } from '~/processing/video-mute/limits'
import { VideoMuteError } from '~/processing/video-mute/errors'
import {
  DEFAULT_TARGET_LUFS, DIRECTION_TOLERANCE_LU, MAX_TARGET_LUFS, MIN_TARGET_LUFS, TARGET_STEP_LUFS,
  VideoLoudnessError,
  type LoudnessAnalysis, type LoudnessEngine, type LoudnessErrorCode, type LoudnessMode,
  type LoudnessOutput, type LoudnessPhase,
} from '~/processing/video-loudness/types'

interface LoudnessTask {
  id: number
  inputRevision: number
  mode: LoudnessMode
  target: number
}

interface LoudnessResult extends Omit<LoudnessOutput, 'bytes'> {
  task: LoudnessTask
  url: string
  name: string
  size: number
}

/** Owns one media session. Late tasks cannot update the next selection. */
export function useVideoLoudness(mode: MaybeRefOrGetter<LoudnessMode>) {
  const { isAgentMode } = useAgentMode()
  const inputRevision = ref(0)
  const execution = shallowRef<LoudnessTask>()
  const file = shallowRef<File | null>(null)
  const analysis = shallowRef<LoudnessAnalysis | null>(null)
  const result = shallowRef<LoudnessResult | null>(null)
  const settingsChanged = ref(false)
  const sourceUrl = ref('')
  const target = ref<number | string>(DEFAULT_TARGET_LUFS)
  const phase = ref<LoudnessPhase | 'idle' | 'ready' | 'failed'>('idle')
  const busy = ref(false)
  const error = ref<LoudnessErrorCode | ''>('')
  const byteLimit = ref(MOBILE_VIDEO_BYTE_LIMIT)
  // An isolated Agent document neither queries the normal offline cache nor
  // registers its root-scope controller. Only load FFmpeg for selected media.
  const offline = isAgentMode.value ? undefined : useOfflineAvailability('video-loudness')
  const offlineReady = offline?.ready ?? ref(false)
  let generation = 0
  let controller: AbortController | undefined
  let engine: LoudnessEngine | undefined
  let disposed = false

  const numericTarget = computed(() => target.value === '' ? Number.NaN : Number(target.value))
  const validTarget = computed(() => Number.isFinite(numericTarget.value)
    && numericTarget.value >= MIN_TARGET_LUFS && numericTarget.value <= MAX_TARGET_LUFS
    && (!isAgentMode.value || Number.isInteger(numericTarget.value * (1 / TARGET_STEP_LUFS))))
  const direction = computed(() => {
    if (!analysis.value || !validTarget.value) return undefined
    const difference = numericTarget.value - analysis.value.measurement.inputI
    if (Math.abs(difference) <= DIRECTION_TOLERANCE_LU) return 'at-target'
    return (toValue(mode) === 'increase' ? difference < 0 : difference > 0) ? 'direction' : undefined
  })
  const expectedChange = computed(() => analysis.value && validTarget.value
    ? numericTarget.value - analysis.value.measurement.inputI : undefined)
  const canProcess = computed(() => Boolean(analysis.value) && validTarget.value && !direction.value && !busy.value)
  const currentResult = computed(() => {
    const output = result.value
    return output && output.task === execution.value && output.task.inputRevision === inputRevision.value
      && output.task.mode === toValue(mode) && output.target === numericTarget.value && !busy.value && !error.value
      ? output : null
  })

  function dropEngine() { engine?.terminate(); engine = undefined }
  function clearResult() {
    if (result.value) URL.revokeObjectURL(result.value.url)
    result.value = null
    settingsChanged.value = false
  }
  watch([numericTarget, () => toValue(mode)], () => {
    if (!result.value && !(busy.value && analysis.value)) return
    if (busy.value) invalidate()
    clearResult()
    phase.value = 'ready'
    settingsChanged.value = true
  }, { flush: 'sync' })
  function invalidate() {
    generation += 1
    controller?.abort()
    controller = undefined
    dropEngine()
    busy.value = false
  }
  function current(id: number) { return !disposed && generation === id && !controller?.signal.aborted }
  function begin() {
    generation += 1
    controller = new AbortController()
    busy.value = true
    error.value = ''
    return { id: generation, signal: controller.signal }
  }
  function failure(reason: unknown): LoudnessErrorCode {
    if (reason instanceof VideoLoudnessError) return reason.code
    if (reason instanceof VideoMuteError) {
      if (reason.code === 'cancelled') return 'cancelled'
      if (reason.code === 'engine-load-failed') return 'engine-failed'
      if (reason.code === 'corrupt') return 'corrupt'
    }
    return phase.value === 'loading' ? 'engine-failed' : 'process-failed'
  }
  async function engineFor(id: number, signal: AbortSignal) {
    if (!current(id)) throw new VideoLoudnessError('cancelled')
    if (engine?.loaded) return engine
    phase.value = 'loading'
    const support = offline ? await import('~/processing/video-loudness/offline') : undefined
    if (!current(id)) throw new VideoLoudnessError('cancelled')
    // Only activation precedes Worker startup; cache warming never delays audio.
    if (offline && support && !await support.prepareLoudnessOffline(offline.buildId, false) && !navigator.onLine) {
      offline.invalidate()
      throw new VideoLoudnessError('engine-failed')
    }
    if (!current(id)) throw new VideoLoudnessError('cancelled')
    const module = await import('~/processing/video-loudness/engine')
    if (!current(id)) throw new VideoLoudnessError('cancelled')
    const created = module.createLoudnessEngine()
    engine = created
    await created.load(signal)
    if (!current(id) || engine !== created) {
      created.terminate()
      throw new VideoLoudnessError('cancelled')
    }
    // Offline support is best effort; failure never changes audio processing.
    if (offline && support) {
      void support.prepareLoudnessOffline(offline.buildId).then(() => { if (!disposed) void offline.refresh() })
    }
    return created
  }
  async function bytesFor(selected: File, id: number) {
    const bytes = new Uint8Array(await selected.arrayBuffer())
    if (!current(id)) throw new VideoLoudnessError('cancelled')
    return bytes
  }
  async function analyze() {
    const selected = file.value
    if (!selected || busy.value) return
    analysis.value = null
    clearResult()
    const task = begin()
    try {
      const loaded = await engineFor(task.id, task.signal)
      const { analyzeLoudness } = await import('~/processing/video-loudness/engine')
      const output = await analyzeLoudness(await bytesFor(selected, task.id), loaded, {
        signal: task.signal,
        onPhase: value => { if (current(task.id)) phase.value = value },
      })
      if (!current(task.id)) return
      analysis.value = output
      phase.value = 'ready'
    }
    catch (reason) {
      if (!current(task.id)) return
      error.value = failure(reason)
      phase.value = 'failed'
      dropEngine()
    }
    finally {
      if (current(task.id)) { busy.value = false; controller = undefined }
    }
  }
  async function select(selected: File) {
    inputRevision.value++
    invalidate()
    clearResult()
    analysis.value = null
    if (sourceUrl.value) URL.revokeObjectURL(sourceUrl.value)
    sourceUrl.value = ''
    file.value = null
    error.value = ''
    phase.value = 'idle'
    byteLimit.value = videoByteLimit(readDeviceHints())
    if (!isSupportedVideoSelection(selected)) { error.value = 'unsupported'; return }
    if (!selected.size) { error.value = 'empty'; return }
    if (selected.size > byteLimit.value) { error.value = 'too-large'; return }
    file.value = selected
    sourceUrl.value = URL.createObjectURL(selected)
    await analyze()
  }
  async function process() {
    if (!canProcess.value || !file.value || !analysis.value) return
    const selected = file.value
    const original = analysis.value
    const applied: LoudnessTask = {
      id: (execution.value?.id ?? 0) + 1, inputRevision: inputRevision.value,
      target: numericTarget.value, mode: toValue(mode),
    }
    execution.value = applied
    clearResult()
    const task = begin()
    try {
      const loaded = await engineFor(task.id, task.signal)
      const { normalizeLoudness } = await import('~/processing/video-loudness/engine')
      const output = await normalizeLoudness(await bytesFor(selected, task.id), original, applied.target, applied.mode, loaded, {
        signal: task.signal,
        onPhase: value => { if (current(task.id)) phase.value = value },
      })
      if (!current(task.id)) return
      const buffer = new ArrayBuffer(output.bytes.byteLength)
      new Uint8Array(buffer).set(output.bytes)
      const blob = new Blob([buffer], { type: output.summary.container === 'mp4' ? 'video/mp4' : 'video/webm' })
      const leaf = selected.name.split(/[/\\]/).pop() ?? 'video'
      const stem = [...leaf.replace(/\.[^.]*$/, '')].filter(character => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127).join('').slice(0, 180) || 'video'
      const { bytes: _bytes, ...measurements } = output
      result.value = {
        ...measurements,
        task: applied,
        url: URL.createObjectURL(blob),
        name: `${stem}.${toValue(mode) === 'increase' ? 'increased' : 'decreased'}.${output.summary.container}`,
        size: blob.size,
      }
      phase.value = 'ready'
    }
    catch (reason) {
      if (!current(task.id)) return
      error.value = failure(reason)
      phase.value = 'failed'
      dropEngine()
    }
    finally {
      if (current(task.id)) { busy.value = false; controller = undefined }
    }
  }
  function cancel() {
    invalidate()
    phase.value = analysis.value ? 'ready' : 'failed'
    error.value = 'cancelled'
  }
  function reset() {
    inputRevision.value++
    invalidate()
    clearResult()
    if (sourceUrl.value) URL.revokeObjectURL(sourceUrl.value)
    sourceUrl.value = ''
    file.value = null
    analysis.value = null
    target.value = DEFAULT_TARGET_LUFS
    error.value = ''
    phase.value = 'idle'
  }
  onMounted(() => { byteLimit.value = videoByteLimit(readDeviceHints()) })
  onBeforeUnmount(() => { reset(); disposed = true })
  return {
    file, analysis, result: currentResult, inputRevision, execution, settingsChanged, sourceUrl, target, numericTarget, validTarget, phase, busy, error,
    byteLimit, offlineReady, direction, expectedChange, canProcess, select, analyze, process, cancel, reset,
  }
}
