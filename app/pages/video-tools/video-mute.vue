<script setup lang="ts">
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import { formatBinaryBytes } from '~/processing/image-compression/image'
import { isSupportedVideoSelection } from '~/processing/video-mute/accept'
import { muteErrorKey, muteFailureCode, VideoMuteError, type MuteFailureCode } from '~/processing/video-mute/errors'
import type { VideoEngine } from '~/processing/video-mute/ffmpegClient'
import { detectVideoContainer, formatVideoDuration, type VideoContainer } from '~/processing/video-mute/inspect'
import { readDeviceHints, videoByteLimit } from '~/processing/video-mute/limits'
import { mutedDownloadName } from '~/processing/video-mute/names'
import { displayPercent } from '~/processing/video-mute/progress'
import { inspectVideo, removeVideoAudio, type MuteOutput } from '~/processing/video-mute/processor'
import type { ProbeSummary } from '~/processing/video-mute/probeVideo'
import { createMuteTasks, type MuteTask } from '~/processing/video-mute/task'

// FFmpeg loads only after a video is chosen. The page render itself does not start it.
definePageMeta({ layout: 'default' })
const { t, localePath } = useI18n()
const { mode, isAgentMode } = useAgentMode()
const mounted = ref(false)
const inputRevision = ref(0)
type Execution = { id: number, inputRevision: number, videoStreamIndex: number }
const execution = shallowRef<Execution>()
const tool = useLocalizedTool('video-mute')
const category = useCategoryCopy('video-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
if (!isAgentMode.value) {
  useBreadcrumbStructuredData(() => [
    { name: t('common.home'), path: localePath('/') },
    { name: category.value.name, path: localePath('/video-tools') },
    { name: tool.value.name, path: localePath('/video-tools/video-mute') },
  ])
}

const ACCEPT = 'video/mp4,video/webm,.mp4,.webm'

type AudioStatus = 'unchecked' | 'detected' | 'none' | 'unable'
type Phase = 'idle' | 'loading-engine' | 'analyzing' | 'removing' | 'validating' | 'ready' | 'failed'
type Operation = 'idle' | 'analyze' | 'remove'
interface MuteResult {
  task: Execution
  durationMs: number
  /** Page-owned object URL of the validated output. Never the original file. */
  url: string
  name: string
  size: number
  format: string
}

const file = shallowRef<File | null>(null)
const probe = shallowRef<ProbeSummary | null>(null)
const containerHint = shallowRef<VideoContainer | undefined>(undefined)
const phase = ref<Phase>('idle')
const operation = ref<Operation>('idle')
const previewBroken = ref(false)
const resultPreviewBroken = ref(false)
const failure = ref<MuteFailureCode>()
const errorKey = computed(() => failure.value ? muteErrorKey(failure.value) : '')
const errorSize = ref('')
const oversize = ref(false)
const audioStatus = ref<AudioStatus>('unchecked')
const audioCount = ref(0)
const previewMode = ref<'original' | 'result'>('original')
const previewUrl = ref('')
const progress = ref<number | undefined>(undefined)
const byteLimit = ref(0)
const result = shallowRef<MuteResult | null>(null)
const videoEl = useTemplateRef<HTMLVideoElement>('videoEl')
const replaceInput = useTemplateRef<HTMLInputElement>('replaceInput')
const tasks = createMuteTasks()
let session: VideoEngine | undefined

const fileSize = computed(() => file.value ? formatBinaryBytes(file.value.size) : '')
const durationLabel = computed(() => {
  const seconds = probe.value?.duration
  if (seconds) return formatVideoDuration(seconds) ?? t('pages.mute.unavailable')
  return operation.value === 'analyze' ? t('pages.mute.checking') : t('pages.mute.unavailable')
})
const resolutionLabel = computed(() => {
  if (probe.value) return `${probe.value.width} × ${probe.value.height}`
  return operation.value === 'analyze' ? t('pages.mute.checking') : t('pages.mute.unavailable')
})
const formatLabel = computed(() => {
  if (probe.value) return probe.value.container === 'webm' ? 'WebM' : 'MP4'
  if (containerHint.value === 'MP4' || containerHint.value === 'WebM') return containerHint.value
  return operation.value === 'analyze' ? t('pages.mute.checking') : t('pages.mute.unavailable')
})
const audioLabel = computed(() => audioStatus.value === 'detected'
  ? t('pages.mute.audioDetectedCount', { count: audioCount.value })
  : t({
      unchecked: 'pages.mute.audioUnchecked',
      detected: 'pages.mute.audioDetected',
      none: 'pages.mute.audioNone',
      unable: 'pages.mute.audioUnable',
    }[audioStatus.value]))
const canRemove = computed(() => operation.value === 'idle' && !oversize.value && (probe.value?.audioCount ?? 0) > 0)
const showProcessing = computed(() => operation.value === 'remove')
const processingLabel = computed(() => {
  if (phase.value === 'validating') return t('pages.mute.validating')
  if (phase.value === 'loading-engine') return t('pages.mute.loadingEngine')
  return t('pages.mute.removing')
})
const statusLine = computed(() => {
  if (operation.value !== 'analyze') return ''
  return phase.value === 'analyzing' ? t('pages.mute.analyzing') : t('pages.mute.loadingEngine')
})
const removeHint = computed(() => {
  if (oversize.value || errorKey.value) return ''
  if (operation.value === 'analyze' || !probe.value) return t('pages.mute.removeChecking')
  if (audioStatus.value === 'none') return t('pages.mute.audioNoneBody')
  if (audioStatus.value === 'unable') return t('pages.mute.removeUnable')
  return t('pages.mute.removeBody')
})
const showRetry = computed(() => Boolean(file.value) && operation.value === 'idle' && !oversize.value && (
  audioStatus.value === 'unable' || (!probe.value && (errorKey.value === 'pages.mute.engineFailed' || errorKey.value === 'pages.mute.cancelled'))
))
const activePreviewUrl = computed(() => previewMode.value === 'result' && result.value ? result.value.url : previewUrl.value)
const showVideo = computed(() => {
  if (previewMode.value === 'result') return Boolean(result.value) && !resultPreviewBroken.value
  return Boolean(previewUrl.value) && !previewBroken.value
})

const agentError = computed<AgentErrorCode | undefined>(() => {
  switch (failure.value) {
    case undefined: return probe.value?.audioCount === 0 ? 'invalid_input' : undefined
    case 'cancelled': return undefined
    case 'empty': case 'too-large': case 'no-video': return 'invalid_input'
    case 'unsupported': case 'unsupported-codec': return 'unsupported_format'
    case 'download-failed': return 'download_start_failed'
    default: return probe.value ? 'processing_failed' : 'input_read_failed'
  }
})
const validResult = computed(() => {
  const task = result.value?.task
  return task && task === execution.value && task.inputRevision === inputRevision.value
    && task.videoStreamIndex === probe.value?.videoStreamIndex && operation.value === 'idle'
})
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (agentError.value) return 'error'
  if (failure.value === 'cancelled') return 'cancelled'
  if (operation.value === 'analyze') return 'reading'
  if (operation.value === 'remove') return 'processing'
  if (validResult.value) return 'completed'
  return probe.value ? 'ready' : 'idle'
})
const outputAttributes = computed(() => {
  const current = result.value
  if (agentState.value !== 'completed' || !current) return {}
  return {
    'data-agent-outcome': 'muted',
    'data-agent-applied-video-stream-index': current.task.videoStreamIndex,
    'data-agent-output-duration-ms': current.durationMs,
    'data-agent-output-bytes': current.size,
  }
})
const resultBinding = computed(() => ({
  ...outputAttributes.value,
  'data-agent-input-revision': result.value?.task.inputRevision,
  'data-agent-execution-id': result.value?.task.id,
}))

function setError(code: MuteFailureCode) {
  failure.value = code
  errorSize.value = code === 'too-large' ? formatBinaryBytes(byteLimit.value) : ''
}

function clearError() {
  failure.value = undefined
  errorSize.value = ''
}

function revokeVideoUrl(url: string) {
  // The keyed player can still be loading metadata until Vue replaces it.
  const player = videoEl.value
  if (player?.getAttribute('src') === url) {
    player.pause()
    player.removeAttribute('src')
    player.load()
  }
  URL.revokeObjectURL(url)
}

function releasePreview() {
  if (previewUrl.value) revokeVideoUrl(previewUrl.value)
  previewUrl.value = ''
}

function releaseResult() {
  if (result.value) revokeVideoUrl(result.value.url)
  result.value = null
  resultPreviewBroken.value = false
  previewMode.value = 'original'
}

function dropSession() {
  session?.terminate()
  session = undefined
}

async function engineFor(task: MuteTask): Promise<VideoEngine> {
  if (!tasks.isCurrent(task.id)) throw new VideoMuteError('cancelled')
  if (session?.loaded) return session
  phase.value = 'loading-engine'
  const { createVideoEngine } = await import('~/processing/video-mute/ffmpegClient')
  if (!tasks.isCurrent(task.id)) throw new VideoMuteError('cancelled')
  const created = createVideoEngine()
  session = created
  try {
    await created.load(task.signal)
  }
  catch (error) {
    created.terminate()
    if (session === created) session = undefined
    throw error
  }
  if (!tasks.isCurrent(task.id) || session !== created) {
    created.terminate()
    if (session === created) session = undefined
    throw new VideoMuteError('cancelled')
  }
  return created
}

async function readVideoBytes(selected: File, signal: AbortSignal) {
  const { fetchFile } = await import('@ffmpeg/util')
  if (signal.aborted) throw new VideoMuteError('cancelled')
  const bytes = await fetchFile(selected)
  if (signal.aborted) throw new VideoMuteError('cancelled')
  if (!(bytes instanceof Uint8Array) || bytes.byteLength !== selected.size) throw new VideoMuteError('process-failed')
  return bytes
}

function applyProbe(summary: ProbeSummary) {
  probe.value = summary
  audioCount.value = summary.audioCount
  audioStatus.value = summary.audioCount > 0 ? 'detected' : 'none'
  containerHint.value = summary.container === 'webm' ? 'WebM' : 'MP4'
}

function publish(output: MuteOutput, originalName: string, task: Execution) {
  if (task !== execution.value || task.inputRevision !== inputRevision.value) return
  if (!output.summary.duration) throw new VideoMuteError('output-invalid')
  releaseResult()
  const container = output.summary.container
  const copy = new ArrayBuffer(output.bytes.byteLength)
  new Uint8Array(copy).set(output.bytes)
  const blob = new Blob([copy], { type: container === 'webm' ? 'video/webm' : 'video/mp4' })
  result.value = {
    task,
    durationMs: Math.round(output.summary.duration * 1000),
    url: URL.createObjectURL(blob),
    name: mutedDownloadName(originalName, container),
    size: blob.size,
    format: container === 'webm' ? 'WebM' : 'MP4',
  }
  previewMode.value = 'result'
  phase.value = 'ready'
}

// Even a rejected replacement invalidates a running job and its delivery.
// Keep the prior preview until a replacement passes the selection checks.
function invalidateSelection() {
  inputRevision.value++
  const wasRunning = tasks.running
  tasks.invalidate()
  if (wasRunning) dropSession()
  releaseResult()
  clearError()
  operation.value = 'idle'
  phase.value = 'idle'
  probe.value = null
  audioStatus.value = 'unchecked'
  audioCount.value = 0
  progress.value = undefined
}

async function loadVideo(selected: File) {
  invalidateSelection()
  if (!isSupportedVideoSelection(selected)) {
    setError('unsupported')
    return
  }
  if (!selected.size) {
    setError('empty')
    return
  }
  const limit = videoByteLimit(readDeviceHints())
  byteLimit.value = limit
  oversize.value = false
  previewBroken.value = false
  containerHint.value = undefined
  releasePreview()
  file.value = selected
  previewUrl.value = URL.createObjectURL(selected)

  if (selected.size > limit) {
    oversize.value = true
    operation.value = 'idle'
    setError('too-large')
    return
  }

  const task = tasks.start()
  if (!task) return
  operation.value = 'analyze'
  phase.value = 'loading-engine'
  try {
    const detected = await detectVideoContainer(selected)
    if (!tasks.isCurrent(task.id)) return
    containerHint.value = detected
    if (detected !== 'MP4' && detected !== 'WebM') {
      audioStatus.value = 'unable'
      setError('unsupported')
      return
    }
    const engine = await engineFor(task)
    if (!tasks.isCurrent(task.id)) return
    phase.value = 'analyzing'
    const bytes = await readVideoBytes(selected, task.signal)
    const summary = await inspectVideo(bytes, detected, engine, task.signal)
    if (!tasks.isCurrent(task.id)) return
    applyProbe(summary)
    phase.value = 'idle'
  }
  catch (error) {
    if (!tasks.isCurrent(task.id)) return
    const code = muteFailureCode(error)
    audioStatus.value = 'unable'
    phase.value = 'failed'
    if (code !== 'cancelled') setError(code)
  }
  finally {
    if (tasks.isCurrent(task.id)) {
      tasks.finish(task.id)
      operation.value = 'idle'
    }
  }
}

async function removeAudio() {
  const source = probe.value
  const selected = file.value
  if (!source || !selected || source.audioCount < 1 || operation.value !== 'idle') return
  const task = tasks.start()
  if (!task) return
  const snapshot = { id: (execution.value?.id ?? 0) + 1, inputRevision: inputRevision.value, videoStreamIndex: source.videoStreamIndex }
  execution.value = snapshot
  clearError()
  releaseResult()
  operation.value = 'remove'
  phase.value = 'removing'
  progress.value = undefined
  try {
    const engine = await engineFor(task)
    if (!tasks.isCurrent(task.id)) return
    phase.value = 'removing'
    const bytes = await readVideoBytes(selected, task.signal)
    const output = await removeVideoAudio(bytes, source, engine, task.signal, (ratio) => {
      if (!tasks.isCurrent(task.id) || phase.value === 'validating') return
      const next = displayPercent(ratio)
      if (next !== undefined) progress.value = next
    }, (next) => {
      if (!tasks.isCurrent(task.id)) return
      phase.value = next
      if (next === 'validating') progress.value = undefined
    })
    if (!tasks.isCurrent(task.id)) return
    publish(output, selected.name, snapshot)
  }
  catch (error) {
    if (!tasks.isCurrent(task.id)) return
    releaseResult()
    phase.value = 'failed'
    const code = muteFailureCode(error)
    if (code !== 'cancelled') setError(code)
  }
  finally {
    if (tasks.isCurrent(task.id)) {
      tasks.finish(task.id)
      operation.value = 'idle'
    }
  }
}

function cancelProcessing() {
  if (operation.value === 'idle') return
  tasks.cancel()
  dropSession()
  operation.value = 'idle'
  phase.value = 'idle'
  progress.value = undefined
  releaseResult()
  setError('cancelled')
}

function retryAnalysis() {
  const selected = file.value
  if (selected && operation.value === 'idle') void loadVideo(selected)
}

function onSelect(files: File[]) {
  const selected = files[0]
  if (selected) void loadVideo(selected)
}

function onInvalid() {
  invalidateSelection()
  setError('unsupported')
}

function chooseReplacement() {
  replaceInput.value?.click()
}

function onReplace(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const selected = input.files?.[0]
  input.value = ''
  if (selected) void loadVideo(selected)
}

function onPreviewError(event: Event) {
  const element = event.currentTarget
  if (!(element instanceof HTMLVideoElement)) return
  const src = element.currentSrc || element.getAttribute('src') || ''
  if (!src) return
  if (previewMode.value === 'result') {
    if (result.value && src === result.value.url) resultPreviewBroken.value = true
    return
  }
  if (src === previewUrl.value) previewBroken.value = true
}

function downloadResult(event: MouseEvent) {
  const current = result.value
  if (!current || !validResult.value || !(event.currentTarget instanceof HTMLButtonElement) || !event.currentTarget.isConnected) return
  try {
    const anchor = document.createElement('a')
    anchor.href = current.url
    anchor.download = current.name
    anchor.rel = 'noopener'
    document.body.append(anchor)
    anchor.click()
    anchor.remove()
  }
  catch {
    setError('download-failed')
  }
}

function reset() {
  tasks.invalidate()
  dropSession()
  releasePreview()
  releaseResult()
  file.value = null
  probe.value = null
  operation.value = 'idle'
  phase.value = 'idle'
}

onMounted(() => {
  byteLimit.value = videoByteLimit(readDeviceHints())
  mounted.value = true
})
useAgentDocument(() => {
  mounted.value = false
  reset()
})
onBeforeUnmount(reset)
</script>

<template>
  <div
    class="mute-tool"
    data-agent-tool="video-mute"
    :data-agent-version="agentContractVersion"
    :data-agent-mode="mode"
    :data-agent-state="agentState"
    :data-agent-error="agentError"
    :data-agent-failure="failure ?? (probe?.audioCount === 0 ? 'no-audio' : undefined)"
    :data-agent-stage="operation !== 'idle' ? phase : undefined"
    :data-agent-input-revision="inputRevision"
    :data-agent-execution-id="execution?.id ?? 0"
    :data-agent-execution-revision="execution?.inputRevision"
    :data-agent-byte-limit="byteLimit"
    :data-agent-input-type="probe ? 'video/' + probe.container : undefined"
    :data-agent-input-width="probe?.width"
    :data-agent-input-height="probe?.height"
    :data-agent-duration-ms="probe?.duration ? Math.round(probe.duration * 1000) : undefined"
    :data-agent-video-stream-index="probe?.videoStreamIndex"
    :data-agent-video-count="probe?.videoCount"
    :data-agent-audio-count="probe?.audioCount"
    :data-agent-subtitle-count="probe?.subtitleCount"
    :data-agent-data-count="probe?.dataCount"
    v-bind="outputAttributes"
  >
    <nav v-if="!isAgentMode" :aria-label="t('common.breadcrumb')" class="mute-breadcrumb">
      <NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <NuxtLink :to="localePath('/video-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>
    <header class="mute-heading">
      <ToolsPageTitle><h1>{{ tool.name }}</h1></ToolsPageTitle>
      <AgentModeBar v-if="isAgentMode" />
      <p v-else>{{ tool.description }}</p>
    </header>

    <div v-if="!file" class="mute-entrance">
      <FilePicker
        :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
        :accept="ACCEPT"
        :primary-text="t('pages.mute.drop')"
        :secondary-text="t('pages.mute.browse')"
        :detail-text="t('pages.mute.formats')"
        :trust-text="t('pages.mute.private')"
        :multiple="false"
        :local-only="true"
        @select="onSelect"
        @invalid="onInvalid"
      />
      <p v-if="errorKey" class="mute-error" role="alert">
        <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ errorSize ? t(errorKey, { size: errorSize }) : t(errorKey) }}
      </p>
    </div>

    <section v-else class="mute-workspace" :aria-label="t('pages.mute.workspace')" :data-audio-status="audioStatus" :data-phase="phase" :data-oversize="oversize ? 'true' : 'false'">
      <div class="mute-preview-column">
        <div class="mute-preview-header">
          <div class="mute-preview-copy">
            <h2>{{ t('pages.mute.preview') }}</h2>
            <p class="mute-filename" translate="no" :title="file.name">{{ file.name }}</p>
          </div>
          <div class="mute-preview-actions">
            <div v-if="result" class="mute-segments" role="radiogroup" :aria-label="t('pages.mute.compare')">
              <label class="mute-segment" :class="{ selected: previewMode === 'original' }">
                <input v-model="previewMode" class="sr-only" type="radio" name="mute-preview-source" value="original">
                <span>{{ t('pages.mute.original') }}</span>
              </label>
              <label class="mute-segment" :class="{ selected: previewMode === 'result' }">
                <input v-model="previewMode" class="sr-only" type="radio" name="mute-preview-source" value="result">
                <span>{{ t('pages.mute.result') }}</span>
              </label>
            </div>
            <button type="button" class="mute-button mute-button-quiet" data-agent-id="replace" @click="chooseReplacement">
              <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('pages.mute.change') }}
            </button>
            <input ref="replaceInput" class="mute-replace-input" data-agent-id="replace-input" type="file" tabindex="-1" aria-hidden="true" :accept="ACCEPT" @change="onReplace">
          </div>
        </div>

        <div class="mute-stage">
          <video
            v-if="showVideo"
            :key="activePreviewUrl"
            ref="videoEl"
            class="mute-video"
            :src="activePreviewUrl || undefined"
            :aria-label="t('pages.mute.previewLabel', { name: file.name })"
            preload="metadata"
            controls
            playsinline
            @error="onPreviewError"
          />
          <div v-else class="mute-stage-status mute-stage-failed">
            <UIcon class="mute-stage-icon" name="i-lucide-video-off" aria-hidden="true" />
            <template v-if="previewMode === 'result' && result">
              <p class="mute-stage-title">{{ t('pages.mute.resultPreviewUnavailable') }}</p>
              <p class="mute-stage-detail">{{ t('pages.mute.resultPreviewBody') }}</p>
            </template>
            <template v-else>
              <p class="mute-stage-title">{{ t('pages.mute.previewUnavailable') }}</p>
              <p class="mute-stage-detail">{{ t('pages.mute.previewUnavailableBody') }}</p>
              <button type="button" class="mute-button mute-button-secondary" @click="chooseReplacement">
                {{ t('pages.mute.change') }}
              </button>
            </template>
          </div>
        </div>

        <p v-if="errorKey" class="mute-error" role="alert">
          <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ errorSize ? t(errorKey, { size: errorSize }) : t(errorKey) }}
        </p>
      </div>

      <aside class="mute-panel" aria-labelledby="mute-information-heading">
        <h2 id="mute-information-heading">{{ t('pages.mute.information') }}</h2>
        <dl class="mute-info">
          <div>
            <dt>{{ t('pages.mute.fileName') }}</dt>
            <dd class="mute-info-name" translate="no" :title="file.name">{{ file.name }}</dd>
          </div>
          <div>
            <dt>{{ t('pages.mute.fileSize') }}</dt>
            <dd>{{ fileSize }}</dd>
          </div>
          <div>
            <dt>{{ t('pages.mute.duration') }}</dt>
            <dd>{{ durationLabel }}</dd>
          </div>
          <div>
            <dt>{{ t('pages.mute.resolution') }}</dt>
            <dd>{{ resolutionLabel }}</dd>
          </div>
          <div>
            <dt>{{ t('pages.mute.format') }}</dt>
            <dd>{{ formatLabel }}</dd>
          </div>
          <div>
            <dt>{{ t('pages.mute.audioTrack') }}</dt>
            <dd><span class="mute-status">{{ audioLabel }}</span></dd>
          </div>
        </dl>
        <p class="mute-hint">{{ t('pages.mute.audioNote') }}</p>
        <p v-if="statusLine" class="mute-note" role="status">{{ statusLine }}</p>
        <button v-if="operation === 'analyze'" type="button" class="mute-button mute-button-quiet" data-action="cancel-processing" data-agent-id="cancel-read" @click="cancelProcessing">
          {{ t('common.cancel') }}
        </button>

        <hr class="mute-divider">

        <h2>{{ t('pages.mute.removeTitle') }}</h2>
        <button type="button" class="mute-button mute-button-primary" data-action="remove-audio" data-agent-id="submit" :disabled="!canRemove" :aria-busy="showProcessing" @click="removeAudio">
          <UIcon name="i-lucide-volume-x" aria-hidden="true" />{{ t('pages.mute.remove') }}
        </button>
        <p v-if="removeHint" class="mute-note">{{ removeHint }}</p>
        <p v-if="probe && probe.videoCount > 1" class="mute-hint">{{ t('pages.mute.onlyFirstVideo') }}</p>
        <button v-if="showRetry" type="button" class="mute-button mute-button-secondary" data-action="retry-engine" data-agent-id="retry" @click="retryAnalysis">
          {{ t('pages.mute.retry') }}
        </button>

        <div class="mute-output">
          <span>{{ t('pages.mute.output') }}</span>
          <span>{{ formatLabel }}</span>
        </div>
        <p class="mute-hint">{{ t('pages.mute.outputNote') }}</p>
        <span class="mute-local"><UIcon name="i-lucide-shield-check" aria-hidden="true" />{{ t('common.processedLocally') }}</span>
      </aside>
    </section>

    <section v-if="showProcessing" class="mute-card" aria-labelledby="mute-processing-heading">
      <h2 id="mute-processing-heading">{{ t('pages.mute.processingTitle') }}</h2>
      <p class="mute-note" role="status">
        {{ processingLabel }}<template v-if="progress != null"> · {{ progress }}%</template>
      </p>
      <progress v-if="progress == null" class="mute-progress" :aria-label="t('pages.mute.progress')" />
      <progress v-else class="mute-progress" :value="progress" max="100" :aria-label="t('pages.mute.progress')" />
      <button type="button" class="mute-button mute-button-quiet" data-action="cancel-processing" data-agent-id="cancel" @click="cancelProcessing">
        {{ t('common.cancel') }}
      </button>
    </section>

    <section v-if="result" class="mute-card" aria-labelledby="mute-result-heading" :data-agent-id="agentState === 'completed' ? 'result' : undefined" v-bind="resultBinding">
      <div class="mute-card-heading">
        <h2 id="mute-result-heading">{{ t('pages.mute.resultTitle') }}</h2>
        <span class="mute-status">{{ t('pages.mute.resultAudio') }}</span>
      </div>
      <p class="mute-note">{{ t('pages.mute.success') }}</p>
      <dl class="mute-info">
        <div>
          <dt>{{ t('pages.mute.resultName') }}</dt>
          <dd class="mute-info-name" translate="no" :title="result.name">{{ result.name }}</dd>
        </div>
        <div>
          <dt>{{ t('pages.mute.resultSize') }}</dt>
          <dd>{{ formatBinaryBytes(result.size) }}</dd>
        </div>
        <div>
          <dt>{{ t('pages.mute.resultFormat') }}</dt>
          <dd>{{ result.format }}</dd>
        </div>
      </dl>
      <button type="button" class="mute-button mute-button-primary" data-action="download-video" :data-agent-id="agentState === 'completed' ? 'download' : undefined" v-bind="resultBinding" @click="downloadResult">
        <UIcon name="i-lucide-download" aria-hidden="true" />{{ t('pages.mute.download') }}
      </button>
      <p class="mute-hint">{{ t('pages.mute.downloadNote') }}</p>
    </section>
    <ToolsFacts v-if="!isAgentMode" id="video-mute" />
    <ToolsGuide v-if="!isAgentMode" id="video-mute" />
  </div>
</template>

<style scoped>
.mute-tool { width: 100%; min-width: 0; max-width: 1080px; margin-inline: auto; }
.mute-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.mute-breadcrumb a { transition: color 180ms ease; }
.mute-breadcrumb a:hover { color: var(--color-primary); }
.mute-breadcrumb > .iconify { width: 13px; height: 13px; }
.mute-heading { margin-bottom: 32px; }
.mute-tool .mute-heading h1 { margin: 0 0 14px; color: var(--color-on-surface); font-size: 50px; line-height: 1.08; font-weight: 700; letter-spacing: -.035em; overflow-wrap: anywhere; }
.mute-tool .mute-heading p { margin: 0; color: var(--color-secondary); font-size: 15px; line-height: 1.6; }
.mute-entrance { width: 100%; max-width: 960px; margin-inline: auto; }
.mute-entrance :deep(.file-picker-well) { padding-block: 32px; }
.mute-tool .mute-error { display: flex; align-items: flex-start; gap: 7px; margin: 14px 0 0; color: var(--color-error); font-size: 13px; line-height: 20px; }
.mute-entrance .mute-error { justify-content: center; text-align: center; }
.mute-error > .iconify { flex-shrink: 0; width: 16px; height: 16px; margin-top: 2px; }

.mute-workspace { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: 20px; min-width: 0; }
.mute-preview-column { min-width: 0; }
.mute-preview-header { display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; min-width: 0; margin-bottom: 12px; }
.mute-preview-copy { min-width: 0; }
.mute-tool .mute-preview-copy h2 { margin: 0 0 2px; color: var(--color-on-surface); font-size: 14px; line-height: 20px; font-weight: 600; letter-spacing: -.01em; }
.mute-tool .mute-filename { margin: 0; min-width: 0; overflow: hidden; color: var(--color-secondary); font-size: 12px; line-height: 18px; text-overflow: ellipsis; white-space: nowrap; }
.mute-preview-actions { display: flex; align-items: center; flex: 0 0 auto; gap: 8px; }
.mute-replace-input { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

.mute-stage { position: relative; width: 100%; min-width: 0; aspect-ratio: 16 / 9; overflow: hidden; border: 1px solid rgb(255 255 255 / 8%); border-radius: 20px; background: #15191f; box-shadow: 0 4px 16px rgb(15 23 42 / 6%); }
.mute-video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #0b0d11; }
.mute-video:focus-visible { outline-offset: -4px; }
.mute-stage-status { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 24px; color: #cbd5e1; font-size: 13px; line-height: 20px; text-align: center; }
.mute-stage-failed { gap: 6px; }
.mute-stage-icon { width: 26px; height: 26px; color: #64748b; }
.mute-tool .mute-stage-title { margin: 2px 0 0; color: #f1f5f9; font-size: 15px; line-height: 22px; font-weight: 600; }
.mute-tool .mute-stage-detail { margin: 0; max-width: 40ch; color: #94a3b8; font-size: 12px; line-height: 18px; }
.mute-stage-failed .mute-button { margin-top: 12px; }
.mute-spinner { width: 18px; height: 18px; animation: mute-spin 1s linear infinite; }

.mute-panel { min-width: 0; padding: 20px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 20px; background: white; box-shadow: 0 2px 8px rgb(15 23 42 / 3%); }
.mute-tool .mute-panel h2 { margin: 0 0 14px; color: var(--color-on-surface); font-size: 16px; line-height: 24px; font-weight: 600; letter-spacing: -.01em; }
.mute-info { display: grid; gap: 10px; margin: 0; }
.mute-info > div { display: grid; grid-template-columns: 88px minmax(0, 1fr); gap: 10px; align-items: baseline; }
.mute-info dt { color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.mute-info dd { margin: 0; min-width: 0; color: var(--color-on-surface); font-size: 13px; line-height: 18px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.mute-info-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mute-status { display: inline-flex; align-items: center; gap: 6px; padding: 2px 9px; border-radius: 999px; background: #eef1f7; color: var(--color-secondary); font-size: 11px; line-height: 16px; font-weight: 500; }
.mute-status::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; opacity: .55; }
.mute-tool .mute-hint { margin: 10px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.mute-tool .mute-note { margin: 10px 0 0; color: var(--color-on-surface-variant); font-size: 12px; line-height: 18px; }
.mute-divider { margin: 20px 0; border: 0; border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); }
.mute-output { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-top: 18px; padding-top: 14px; border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.mute-output > span:last-child { color: var(--color-on-surface); font-weight: 500; font-variant-numeric: tabular-nums; }
.mute-local { display: inline-flex; align-items: center; gap: 6px; margin-top: 16px; color: var(--color-secondary); font-size: 11px; line-height: 16px; }
.mute-local > .iconify { width: 14px; height: 14px; }

.mute-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; width: 100%; min-width: 0; min-height: 44px; padding: 9px 14px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--color-secondary); font: inherit; font-size: 13px; font-weight: 500; line-height: 20px; text-align: center; white-space: normal; overflow-wrap: anywhere; transition: background-color 180ms ease, color 180ms ease; }
.mute-button > .iconify { flex-shrink: 0; width: 17px; height: 17px; }
.mute-button:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.mute-button-primary { min-height: 46px; color: white; background: var(--color-primary-container); box-shadow: 0 1px 2px rgb(79 70 229 / 10%); }
.mute-button-primary:hover:not(:disabled) { background: var(--color-primary); }
.mute-button-primary:disabled { color: color-mix(in srgb, var(--color-primary-container) 55%, white); background: color-mix(in srgb, var(--color-primary-container) 28%, white); box-shadow: none; }
.mute-button-secondary { width: auto; color: var(--color-on-surface-variant); border-color: color-mix(in srgb, var(--color-outline-variant) 70%, transparent); background: white; }
.mute-button-secondary:hover:not(:disabled) { background: var(--color-surface-container-low); }
.mute-button-quiet { width: auto; min-height: 36px; padding: 6px 8px; font-size: 12px; }
.mute-button-quiet:hover:not(:disabled) { color: var(--color-on-surface); background: var(--color-surface-container-low); }
.mute-button:disabled { cursor: default; }
.mute-button-quiet:disabled { opacity: .55; }

.mute-segments { display: flex; gap: 3px; padding: 3px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 10px; background: #f7f8fa; }
.mute-segment > span { display: grid; place-items: center; min-height: 30px; padding: 4px 10px; border-radius: 8px; color: var(--color-secondary); font-size: 12px; line-height: 18px; font-weight: 500; cursor: pointer; }
.mute-segment.selected > span { background: white; color: var(--color-primary); box-shadow: 0 1px 3px rgb(15 23 42 / 6%); }
.mute-segment:has(input:focus-visible) > span { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }

.mute-card { margin-top: 24px; padding: 20px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 20px; background: white; box-shadow: 0 2px 8px rgb(15 23 42 / 3%); }
.mute-card-heading { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.mute-tool .mute-card h2 { margin: 0 0 14px; color: var(--color-on-surface); font-size: 17px; line-height: 24px; font-weight: 600; letter-spacing: -.015em; }
.mute-card-heading h2 { margin-bottom: 14px; }
.mute-progress { display: block; width: 100%; height: 5px; margin: 14px 0 12px; border: 0; border-radius: 99px; overflow: hidden; appearance: none; background: var(--color-surface-container-low); }
.mute-progress::-webkit-progress-bar { background: var(--color-surface-container-low); }
.mute-progress::-webkit-progress-value { background: var(--color-primary-container); border-radius: 99px; }
.mute-progress::-moz-progress-bar { background: var(--color-primary-container); }

@media (min-width: 960px) {
  .mute-workspace { grid-template-columns: minmax(0, 65fr) minmax(300px, 35fr); gap: 24px; }
  /* Height follows the viewport so the panel actions stay reachable on laptops. */
  .mute-stage { aspect-ratio: auto; height: clamp(300px, calc(100svh - 430px), 520px); }
  .mute-panel { padding: 22px; }
}
@media (max-width: 639px) {
  .mute-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .mute-tool .mute-heading h1 { font-size: 36px; line-height: 1.1; }
  .mute-heading { margin-bottom: 28px; }
  .mute-tool .mute-heading p { font-size: 14px; }
  .mute-entrance :deep(.file-picker-well) { padding-block: 24px; }
  .mute-preview-header { flex-wrap: wrap; }
  .mute-preview-actions { width: 100%; justify-content: space-between; }
  .mute-stage { min-height: 200px; border-radius: 18px; }
  .mute-panel { padding: 18px; }
  .mute-info > div { grid-template-columns: 80px minmax(0, 1fr); }
  .mute-button-quiet { min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  .mute-breadcrumb a, .mute-button { transition: none; }
  .mute-spinner { animation: none; }
}
@keyframes mute-spin { to { transform: rotate(360deg); } }
</style>
