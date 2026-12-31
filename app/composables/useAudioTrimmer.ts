import type { AgentErrorCode, AgentToolState } from '~/agent/contract'
import { audioLimit, exportPlan, mobileLimit, type Reply, type Request, type Settings, type Source } from '~/processing/audio-trimmer/audio'
import { readDeviceHints } from '~/processing/video-mute/limits'
import { formatTime, parseTime, validRange, type TimeRange } from '~/processing/video-trimmer/range'
import { ProcessingError } from '~/processing/errors'
import { WorkerClient } from '~/processing/worker-client'

function defaults(): Omit<Settings, 'range'> {
  return { action: 'keep', format: 'mp3', bitrate: 192, gain: 100, fadeIn: false, fadeOut: false }
}

export function useAudioTrimmer() {
  const { isAgentMode } = useAgentMode()
  const file = shallowRef<File>()
  const source = shallowRef<Source>()
  const url = ref('')
  const limit = ref(mobileLimit)
  const phase = ref<AgentToolState>('mounting')
  const revision = ref(0)
  const execution = ref(0)
  const executedRevision = ref<number>()
  const start = ref('')
  const end = ref('')
  const options = reactive(defaults())
  const peaks = shallowRef<number[]>()
  const drawing = ref(false)
  const error = ref<'size' | 'input' | 'failed' | 'timeout' | 'engine'>()
  const busy = computed(() => phase.value === 'reading' || phase.value === 'processing')
  const result = shallowRef<{ url: string, size: number, duration: number, key: string, revision: number, id: number, settings: Settings }>()
  const range = computed<TimeRange>({
    get: () => {
      const value = { start: parseTime(start.value) ?? -1, end: parseTime(end.value) ?? -1 }
      return validRange(value, source.value?.duration ?? 0) ? value : { start: 0, end: source.value?.duration ?? 0 }
    },
    set: (value) => { start.value = formatTime(value.start); end.value = formatTime(value.end) },
  })
  const settings = computed<Settings>(() => ({ ...options, range: range.value }))
  const plan = computed(() => {
    if (!source.value || parseTime(start.value) !== range.value.start || parseTime(end.value) !== range.value.end) return
    try { return exportPlan(source.value, settings.value, limit.value) }
    catch { return }
  })
  const issue = computed(() => !source.value ? undefined : !plan.value ? 'range' : plan.value.bytes > limit.value ? 'outputSize' : undefined)
  const key = computed(() => JSON.stringify([start.value, end.value, options]))
  const current = computed(() => {
    const value = result.value
    if (value && phase.value === 'completed' && !issue.value && !error.value && value.key === key.value
      && value.revision === revision.value && value.id === execution.value) return value
  })
  const agentError = computed<AgentErrorCode | undefined>(() => {
    if (issue.value || error.value === 'size') return 'invalid_input'
    if (error.value === 'input') return 'input_read_failed'
    if (error.value) return 'processing_failed'
  })
  const state = computed(() => agentError.value ? 'error' : phase.value)
  let worker: WorkerClient<Request, Reply> | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  function release() {
    clearTimeout(timer)
    worker?.dispose()
    worker = undefined
    drawing.value = false
  }
  function clearResult() {
    if (result.value) URL.revokeObjectURL(result.value.url)
    result.value = undefined
  }
  function reset() {
    release()
    clearResult()
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = ''
    revision.value++
    file.value = source.value = peaks.value = error.value = undefined
    Object.assign(options, defaults())
    start.value = end.value = ''
    phase.value = 'idle'
  }
  function cancel() {
    if (!busy.value) return
    release()
    phase.value = 'cancelled'
  }
  watch(key, () => {
    if (!source.value) return
    if (phase.value === 'processing') release()
    clearResult()
    error.value = undefined
    phase.value = 'ready'
  }, { flush: 'sync' })

  async function run(payload: Request) {
    const background = payload.job === 'wave'
    try {
      worker ??= new WorkerClient<Request, Reply>(new Worker(new URL('../processing/audio-trimmer/audio.worker.ts', import.meta.url), { type: 'module' }))
    }
    catch {
      error.value = 'engine'
      phase.value = 'error'
      return
    }
    const task = worker
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (task !== worker) return
      release()
      if (!background) { phase.value = 'error'; error.value = 'timeout' }
    }, payload.job === 'inspect' ? 60000 : 180000)
    try {
      const reply = await task.run(payload)
      if (worker !== task) return
      if ('source' in reply) {
        source.value = reply.source
        range.value = { start: 0, end: reply.source.duration }
        url.value = URL.createObjectURL(payload.file)
        phase.value = 'ready'
        if (!isAgentMode.value) {
          drawing.value = true
          await run({ ...payload, job: 'wave', source: reply.source })
        }
      }
      else if ('peaks' in reply) peaks.value = reply.peaks
      else if (payload.job === 'export') {
        result.value = {
          url: URL.createObjectURL(reply.output), size: reply.output.size, duration: reply.duration,
          key: key.value, revision: revision.value, id: execution.value, settings: payload.settings,
        }
        phase.value = 'completed'
      }
    }
    catch (cause) {
      if (task !== worker || background) return
      error.value = cause instanceof ProcessingError && cause.code === 'worker-error' ? 'engine' : payload.job === 'inspect' ? 'input' : 'failed'
      phase.value = 'error'
    }
    finally { if (task === worker) release() }
  }
  function select(chosen?: File) {
    reset()
    if (!chosen || !chosen.size || chosen.size > limit.value) {
      error.value = chosen && chosen.size > limit.value ? 'size' : 'input'
      return
    }
    file.value = chosen
    phase.value = 'reading'
    void run({ job: 'inspect', file: chosen, limit: limit.value })
  }
  function submit() {
    if (busy.value || !file.value || !source.value || issue.value) return
    release()
    clearResult()
    error.value = undefined
    phase.value = 'processing'
    execution.value++
    executedRevision.value = revision.value
    void run({ job: 'export', file: file.value, source: source.value, limit: limit.value, settings: settings.value })
  }
  function download() {
    if (!current.value || !file.value) return
    const link = document.createElement('a')
    link.href = current.value.url
    const stem = file.value.name.replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 80)
    link.download = (stem || 'audio') + '-trimmed.' + current.value.settings.format
    link.click()
  }
  onMounted(() => {
    limit.value = audioLimit(readDeviceHints().mobile, navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches)
    phase.value = 'idle'
  })
  useAgentDocument(reset)
  onBeforeUnmount(reset)
  return {
    file, source, url, limit, state, revision, execution, executedRevision, busy, error, agentError, issue,
    start, end, range, options, plan, current, peaks, drawing, select, submit, download, cancel, reset,
  }
}
