<script setup lang="ts">
import ToolStory from '~/components/tools/ToolStory.vue'
import type { AgentErrorCode, AgentToolState } from '~/agent/contract'
import { formatImageBytes } from '~/processing/image-compression/image'
import { ProcessingError } from '~/processing/errors'
import type { ProcessingProgress } from '~/processing/types'
import type { VideoMetadata } from '~/processing/video-frame-extractor/types'
import { readVideoMetadata } from '~/processing/video-frame-extractor/video'
import { isSupportedVideoSelection } from '~/processing/video-mute/accept'
import { detectVideoContainer, formatVideoDuration, type VideoContainer } from '~/processing/video-mute/inspect'
import { ContactSheetError } from '~/processing/video-contact-sheet/errors'
import { contactSheetFilename } from '~/processing/video-contact-sheet/filename'
import { contactSheetLayoutKey } from '~/processing/video-contact-sheet/layout'
import { VideoContactSheetProcessor } from '~/processing/video-contact-sheet/processor'
import type { ContactSheetFormat, ContactSheetSettings, VideoContactSheetResult } from '~/processing/video-contact-sheet/types'
import {
  CONTACT_SHEET_COLUMN_COUNTS,
  CONTACT_SHEET_FRAME_COUNTS,
  CONTACT_SHEET_MAX_SPACING,
  contactSheetFitScale,
  contactSheetRows,
} from '~/utils/contact-sheet-layout'

// All browser media work happens in user actions, never during SSR.
definePageMeta({ layout: 'default' })
const { t, tp, localePath } = useI18n()
const { isAgentMode } = useAgentMode()
const tool = useLocalizedTool('video-contact-sheet')
const category = useCategoryCopy('video-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
if (!isAgentMode.value) {
  useBreadcrumbStructuredData(() => [
    { name: t('common.home'), path: localePath('/') },
    { name: category.value.name, path: localePath('/video-tools') },
    { name: tool.value.name, path: localePath('/video-tools/video-contact-sheet') },
  ])
}

const ACCEPT = 'video/mp4,video/webm,.mp4,.webm'
/** Placeholder geometry: the timestamp strip is a fixed 24px row. */
const CAPTION_HEIGHT = 24
const FALLBACK_ASPECT = 16 / 9

type Stage = 'loading' | 'ready' | 'preview-error'
type Generation = 'idle' | 'running' | 'done' | 'error' | 'cancelled'
type Phase = 'extracting' | 'composing' | 'exporting'

interface SheetResult {
  /** Page-owned Object URL of the encoded image, never the source video. */
  url: string
  name: string
  size: number
  width: number
  height: number
  mimeType: 'image/png' | 'image/jpeg'
  /** Layout that produced this image; a mismatch means it is outdated. */
  layoutKey: string
  format: ContactSheetFormat
  quality: number
  frames: number
  columns: number
}

const file = shallowRef<File | null>(null)
const metadata = shallowRef<VideoMetadata | null>(null)
const container = shallowRef<VideoContainer | undefined>(undefined)
const stage = ref<Stage>('loading')
const previewError = ref('')
const error = ref('')
const reading = ref(false)
const view = ref<'video' | 'sheet'>('sheet')
const previewUrl = ref('')

// Contact sheet settings, mirrored into a plain snapshot when a run starts.
const frameCount = ref(9)
const columns = ref(3)
const showTimestamps = ref(true)
const showNumbers = ref(false)
const spacing = ref(8)
const background = ref<'black' | 'white'>('black')
const exportFormat = ref<ContactSheetFormat>('png')
const quality = ref(90)

const generation = ref<Generation>('idle')
const phase = ref<Phase>('extracting')
const progress = ref(0)
const result = shallowRef<SheetResult | null>(null)
const downloadError = ref('')
const previewOpen = ref(false)
const previewItems = computed(() => result.value ? [{ src: result.value.url, alt: resultAlt.value, label: result.value.name }] : [])

const videoEl = useTemplateRef<HTMLVideoElement>('videoEl')
const replaceInput = useTemplateRef<HTMLInputElement>('replaceInput')
let loadToken = 0
let controller: AbortController | undefined
let engine: VideoContactSheetProcessor | undefined
let runToken = 0
let runController: AbortController | undefined

const fileSize = computed(() => file.value ? formatImageBytes(file.value.size) : '')
const duration = computed(() => metadata.value ? formatVideoDuration(metadata.value.duration) : undefined)
const resolution = computed(() => metadata.value ? `${metadata.value.videoWidth} × ${metadata.value.videoHeight}` : undefined)
const unavailable = computed(() => t('pages.contactSheet.unavailable'))

const aspectRatio = computed(() => {
  const info = metadata.value
  return info && info.videoWidth > 0 && info.videoHeight > 0 ? info.videoWidth / info.videoHeight : FALLBACK_ASPECT
})
const frameAspect = computed(() => metadata.value ? `${metadata.value.videoWidth} / ${metadata.value.videoHeight}` : '16 / 9')
const rows = computed(() => contactSheetRows(frameCount.value, columns.value))
const cells = computed(() => Array.from({ length: frameCount.value }, (_, index) => ({
  index,
  label: String(index + 1).padStart(2, '0'),
})))
/**
 * The placeholder grid is scaled so the whole sheet stays visible. The width is
 * a linear function of the CSS height budget, so no DOM measurement is needed.
 */
const fit = computed(() => contactSheetFitScale({
  frames: frameCount.value,
  columns: columns.value,
  aspectRatio: aspectRatio.value,
  spacing: spacing.value,
  captionHeight: showTimestamps.value ? CAPTION_HEIGHT : 0,
}))
const spacingFill = computed(() => `${(spacing.value / CONTACT_SHEET_MAX_SPACING) * 100}%`)
const qualityFill = computed(() => `${((quality.value - 40) / 60) * 100}%`)
const canvasLabel = computed(() => t('pages.contactSheet.canvasLabel', {
  frames: frameCount.value,
  columns: columns.value,
  rows: rows.value,
}))
const resultAlt = computed(() => t('pages.contactSheet.resultLabel', {
  frames: result.value?.frames ?? frameCount.value,
  columns: result.value?.columns ?? columns.value,
  rows: contactSheetRows(result.value?.frames ?? frameCount.value, result.value?.columns ?? columns.value),
}))

/** The exact settings a sheet would be built from right now. */
const settings = computed<ContactSheetSettings>(() => ({
  frames: frameCount.value,
  columns: columns.value,
  spacing: spacing.value,
  showTimestamps: showTimestamps.value,
  showNumbers: showNumbers.value,
  background: background.value,
}))
const layoutKey = computed(() => contactSheetLayoutKey(settings.value))
/** A sheet built from different settings may be shown, but never downloaded. */
const stale = useStaleResult(result, current => current.layoutKey !== layoutKey.value
  || current.format !== exportFormat.value
  || (exportFormat.value === 'jpg' && current.quality !== quality.value))
const running = computed(() => generation.value === 'running')
watch([layoutKey, exportFormat, () => exportFormat.value === 'jpg' ? quality.value : null], () => {
  if (running.value) cancelRun()
}, { flush: 'sync' })
const canGenerate = computed(() => stage.value === 'ready' && !running.value && !reading.value
  && (!isAgentMode.value || !inputRejected.value))
const canDownload = computed(() => Boolean(result.value) && !stale.value && !running.value)
const inputRejected = ref(false)
const agentError = computed<AgentErrorCode | undefined>(() => {
  if (inputRejected.value) return 'invalid_input'
  if (previewError.value) return 'input_read_failed'
  if (generation.value === 'error') return 'processing_failed'
  if (downloadError.value) return 'download_start_failed'
  return undefined
})
const agentState = computed<AgentToolState>(() => {
  if (reading.value) return 'reading'
  if (agentError.value) return 'error'
  if (!file.value) return 'idle'
  if (running.value) return 'processing'
  if (generation.value === 'cancelled') return 'cancelled'
  if (stale.value) return 'stale'
  return canDownload.value ? 'completed' : 'ready'
})
const parameters = computed(() => ({
  frames: frameCount.value, columns: columns.value, spacing: spacing.value,
  timestamps: showTimestamps.value, numbers: showNumbers.value, background: background.value,
  format: exportFormat.value, quality: exportFormat.value === 'jpg' ? quality.value : undefined,
}))
// The normal page keeps its previous preview on failed replacement. Never
// identify that preview as the newly selected video.
const accepted = computed(() => reading.value || inputRejected.value ? null : metadata.value)
const { revision, start, resultIdentity, samplingBinding } = useVideoSamplingContract(accepted, parameters, agentState, agentError, reset)
const resultBinding = computed(() => resultIdentity.value && result.value
  ? {
      ...resultIdentity.value,
      'data-agent-outcome': 'contact_sheet',
      'data-agent-output-count': result.value.frames,
      'data-agent-output-width': result.value.width,
      'data-agent-output-height': result.value.height,
      'data-agent-output-bytes': result.value.size,
    }
  : undefined)
const completedFrames = computed(() => Math.min(frameCount.value, Math.round(progress.value * frameCount.value)))

const phaseTitle = computed(() => t({
  extracting: 'pages.contactSheet.extracting',
  composing: 'pages.contactSheet.composing',
  exporting: 'pages.contactSheet.exporting',
}[phase.value]))
const phaseDetail = computed(() => phase.value === 'extracting'
  ? t('pages.contactSheet.framesProcessed', { done: completedFrames.value, total: frameCount.value })
  : t('pages.contactSheet.encodingNote'))

const plannedName = computed(() => {
  if (result.value && !stale.value) return result.value.name
  return contactSheetFilename(file.value?.name ?? '', exportFormat.value)
})
const formatLabel = computed(() => exportFormat.value === 'png' ? 'PNG' : 'JPG')
const outputDimensions = computed(() => result.value && !stale.value ? `${result.value.width} × ${result.value.height}` : undefined)
const outputFileSize = computed(() => result.value && !stale.value ? formatImageBytes(result.value.size) : undefined)
const downloadHint = computed(() => {
  if (stale.value) return 'pages.contactSheet.staleNote'
  if (result.value) return 'pages.contactSheet.downloadNote'
  return 'pages.contactSheet.downloadPending'
})

/** This page owns every URL it creates; the player never revokes one. */
function releasePreview() {
  videoEl.value?.pause()
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = ''
}

function releaseResultUrl() {
  previewOpen.value = false
  if (result.value) URL.revokeObjectURL(result.value.url)
  result.value = null
}

function releaseResult() {
  releaseResultUrl()
  generation.value = 'idle'
  phase.value = 'extracting'
  progress.value = 0
  downloadError.value = ''
}

function cancelRun() {
  runController?.abort()
}

function errorKey(cause: unknown) {
  if (cause instanceof ProcessingError && cause.code === 'unsupported-format') return 'pages.contactSheet.unsupportedFormat'
  if (cause instanceof ProcessingError && cause.code === 'processing-failed') return 'pages.contactSheet.metadataFailed'
  return 'pages.contactSheet.unreadable'
}

/** Map a processor failure to one short, translated sentence. */
function failureKey(cause: unknown) {
  if (cause instanceof ContactSheetError) {
    switch (cause.reason) {
      case 'too-large': return 'pages.contactSheet.imageTooLarge'
      case 'canvas': return 'pages.contactSheet.canvasFailed'
      case 'seek': return 'pages.contactSheet.seekFailed'
      case 'frame': return 'pages.contactSheet.frameFailed'
      case 'encode':
      case 'empty':
      case 'mime':
      case 'decode': return 'pages.contactSheet.exportFailed'
      default: return 'pages.contactSheet.generateFailed'
    }
  }
  if (cause instanceof ProcessingError && cause.code === 'unsupported-format') return 'pages.contactSheet.unsupportedFormat'
  return 'pages.contactSheet.generateFailed'
}

function publish(output: VideoContactSheetResult, format: ContactSheetFormat, qualityValue: number, name: string, columnCount: number) {
  const url = URL.createObjectURL(output.blob)
  releaseResultUrl()
  result.value = {
    url,
    name,
    size: output.blob.size,
    width: output.width,
    height: output.height,
    mimeType: output.mimeType,
    layoutKey: output.layoutKey,
    format,
    quality: qualityValue,
    frames: output.frames.length,
    columns: columnCount,
  }
  view.value = 'sheet'
}

async function generate() {
  const selected = file.value
  const info = metadata.value
  if (!selected || !info || !canGenerate.value) return
  // One run at a time: a second click, a new video or a settings change can
  // never let an older run publish over a newer one.
  start()
  const token = ++runToken
  const current = new AbortController()
  runController?.abort()
  runController = current
  const snapshot = settings.value
  const format = exportFormat.value
  const qualityValue = quality.value
  const name = contactSheetFilename(selected.name, format)
  error.value = ''
  downloadError.value = ''
  progress.value = 0
  phase.value = 'extracting'
  releaseResultUrl()
  generation.value = 'running'
  engine ??= new VideoContactSheetProcessor()
  const onProgress = (value: ProcessingProgress) => {
    if (token !== runToken || current.signal.aborted) return
    progress.value = value.value
    if (value.stage === 'composing' || value.stage === 'exporting') phase.value = value.stage
  }
  // Changing only the format or the JPG quality re-encodes the retained canvas;
  // the video is not seeked again.
  const reuseCanvas = engine.hasCanvas(layoutKey.value)
  try {
    const output = reuseCanvas
      ? await engine.reencode(format, qualityValue, { signal: current.signal, onProgress })
      : await engine.process({ file: selected, settings: snapshot, format, quality: qualityValue }, { signal: current.signal, onProgress })
    if (token !== runToken) return
    if (current.signal.aborted) {
      generation.value = 'cancelled'
      return
    }
    publish(output, format, qualityValue, name, snapshot.columns)
    generation.value = 'done'
  }
  catch (cause) {
    if (token !== runToken) return
    if (current.signal.aborted || (cause instanceof ProcessingError && cause.code === 'cancelled')) {
      generation.value = 'cancelled'
      return
    }
    generation.value = 'error'
    error.value = failureKey(cause)
  }
  finally {
    if (token === runToken) runController = undefined
  }
}

function download() {
  const current = result.value
  if (!current || !canDownload.value || (isAgentMode.value && !resultBinding.value)) return
  try {
    const link = document.createElement('a')
    link.href = current.url
    link.download = current.name
    document.body.append(link)
    try { link.click() }
    finally { link.remove() }
    downloadError.value = ''
  }
  catch {
    downloadError.value = 'pages.contactSheet.downloadFailed'
  }
}

function commit(selected: File, info: VideoMetadata, detected: VideoContainer | undefined) {
  releasePreview()
  releaseResult()
  file.value = selected
  metadata.value = info
  container.value = detected
  previewError.value = ''
  error.value = ''
  previewUrl.value = URL.createObjectURL(selected)
  stage.value = 'ready'
}

function beginSelection() {
  revision.value++
  loadToken++
  controller?.abort()
  controller = undefined
  reading.value = false
  // Replacing the video always stops an in-flight sheet: its frames are gone.
  runToken++
  runController?.abort()
  runController = undefined
  // The retained canvas belongs to the previous video, so it can never be reused.
  engine?.dispose()
  releaseResult()
}

async function loadVideo(selected: File) {
  if (!isSupportedVideoSelection(selected)) return onInvalid()
  beginSelection()
  inputRejected.value = false
  const token = loadToken
  const current = new AbortController()
  controller = current
  error.value = ''
  // A first file has no working preview to protect, so the workspace opens at once.
  const initial = !file.value
  if (initial) {
    file.value = selected
    metadata.value = null
    container.value = undefined
    previewError.value = ''
    stage.value = 'loading'
  }
  reading.value = true
  let detected: VideoContainer | undefined
  try {
    detected = await detectVideoContainer(selected)
    if (token !== loadToken) return
    if (detected !== 'MP4' && detected !== 'WebM') throw new ProcessingError('unsupported-format', 'Choose an MP4 or WebM video.')
    const info = await readVideoMetadata(selected, current.signal)
    if (token !== loadToken) return
    commit(selected, info, detected)
  }
  catch (cause) {
    if (token !== loadToken) return
    if (cause instanceof ProcessingError && cause.code === 'cancelled') return
    const key = errorKey(cause)
    if (initial) {
      // Keep the real file details, but never show a player that cannot play.
      container.value = detected
      previewError.value = key
      stage.value = 'preview-error'
    }
    else {
      // A failed replacement must not discard the video that already works.
      inputRejected.value = true
      error.value = key
    }
  }
  finally {
    if (token === loadToken) {
      reading.value = false
      controller = undefined
    }
  }
}

function onSelect(files: File[]) {
  const selected = files[0]
  if (selected) void loadVideo(selected)
}

function onInvalid() {
  beginSelection()
  inputRejected.value = true
  error.value = 'pages.contactSheet.unsupported'
}

function chooseReplacement() {
  if (reading.value) return
  replaceInput.value?.click()
}

function onReplace(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const selected = input.files?.[0]
  input.value = ''
  if (!selected) return
  void loadVideo(selected)
}

function onPreviewError(event: Event) {
  const element = event.currentTarget
  if (!(element instanceof HTMLVideoElement) || stage.value !== 'ready') return
  // Ignore a late error from a source this page already replaced.
  if ((element.currentSrc || element.getAttribute('src') || '') !== previewUrl.value) return
  // Metadata was read successfully, so the file details stay accurate.
  previewError.value = 'pages.contactSheet.unsupportedFormat'
  stage.value = 'preview-error'
}

function reset() {
  beginSelection()
  inputRejected.value = false
  engine = undefined
  releasePreview()
  file.value = null
  metadata.value = null
  container.value = undefined
  previewError.value = ''
  error.value = ''
  reading.value = false
  stage.value = 'loading'
  view.value = 'sheet'
}

onBeforeUnmount(reset)
</script>

<template>
  <div
    class="sheet-tool" data-agent-tool="video-contact-sheet" v-bind="{ ...samplingBinding, ...resultBinding }"
    :data-agent-input-type="accepted ? 'video/' + container?.toLowerCase() : undefined"
    :data-agent-stage="running ? phase : undefined"
  >
    <nav v-if="!isAgentMode" :aria-label="t('common.breadcrumb')" class="sheet-breadcrumb">
      <NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <NuxtLink :to="localePath('/video-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>
    <header class="sheet-heading">
      <ToolsPageTitle><h1>{{ tool.name }}</h1></ToolsPageTitle>
      <AgentModeBar v-if="isAgentMode" />
      <p v-else>{{ t('pages.contactSheet.lead') }}</p>
    </header>

    <div v-if="!file" class="sheet-entrance">
      <FilePicker
        :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
        :accept="ACCEPT"
        :primary-text="t('pages.contactSheet.drop')"
        :secondary-text="t('pages.contactSheet.browse')"
        :detail-text="t('pages.contactSheet.formats')"
        :trust-text="t('pages.contactSheet.private')"
        :multiple="false"
        :local-only="true"
        @select="onSelect"
        @invalid="onInvalid"
      />
      <p v-if="error" class="sheet-error" role="alert">
        <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ t(error) }}
      </p>
    </div>

    <section v-else class="sheet-workspace" :aria-label="t('pages.contactSheet.workspace')">
      <div class="sheet-main">
        <div class="sheet-preview-header">
          <h2>{{ t('pages.contactSheet.preview') }}</h2>
          <div class="sheet-segmented sheet-segmented-compact" role="radiogroup" :aria-label="t('pages.contactSheet.view')">
            <label :class="{ selected: view === 'sheet' }">
              <input v-model="view" class="sr-only" type="radio" name="contact-sheet-view" value="sheet">
              <span>{{ t('pages.contactSheet.viewSheet') }}</span>
            </label>
            <label :class="{ selected: view === 'video' }">
              <input v-model="view" class="sr-only" type="radio" name="contact-sheet-view" value="video">
              <span>{{ t('pages.contactSheet.viewVideo') }}</span>
            </label>
          </div>
        </div>

        <div class="sheet-stage" :data-agent-id="resultBinding ? 'result' : undefined" v-bind="resultBinding" :class="{ 'sheet-stage-video': view === 'video' }">
          <div v-if="stage === 'loading'" class="sheet-stage-status" role="status">
            <UIcon class="sheet-spinner" name="i-lucide-loader-circle" aria-hidden="true" />
            <span>{{ t('pages.contactSheet.reading') }}</span>
          </div>
          <div v-else-if="stage === 'preview-error'" class="sheet-stage-status sheet-stage-failed">
            <UIcon class="sheet-stage-icon" name="i-lucide-video-off" aria-hidden="true" />
            <p class="sheet-stage-title">{{ t('pages.contactSheet.previewUnavailable') }}</p>
            <p class="sheet-stage-detail">{{ t(previewError || 'pages.contactSheet.previewUnavailableBody') }}</p>
            <button type="button" class="sheet-button sheet-button-secondary" @click="chooseReplacement">
              {{ t('pages.contactSheet.change') }}
            </button>
          </div>
          <video
            v-else-if="view === 'video'"
            ref="videoEl"
            class="sheet-video"
            :src="previewUrl || undefined"
            :aria-label="t('pages.contactSheet.previewLabel', { name: file.name })"
            preload="metadata"
            controls
            playsinline
            @error="onPreviewError"
          />
          <!-- The real encoded sheet. Always the same bytes as the download. -->
          <img
            v-else-if="result"
            class="sheet-result"
            :src="result.url"
            :alt="resultAlt"
            :width="result.width"
            :height="result.height"
            decoding="async"
          >
          <!-- Placeholder grid: layout only, shown before anything is generated. -->
          <div
            v-else
            class="sheet-canvas"
            :class="`sheet-canvas-${background}`"
            role="img"
            :aria-label="canvasLabel"
            :style="{
              '--sheet-columns': columns,
              '--sheet-gap': `${spacing}px`,
              '--sheet-fit-coefficient': fit.coefficient,
              '--sheet-fit-offset': fit.offset,
            }"
          >
            <div v-for="cell in cells" :key="cell.index" class="sheet-cell">
              <span class="sheet-frame" :style="{ aspectRatio: frameAspect }">
                <span v-if="showNumbers" class="sheet-frame-number">{{ cell.label }}</span>
              </span>
              <span v-if="showTimestamps" class="sheet-frame-caption">--:--:--</span>
            </div>
          </div>
        </div>

        <button v-if="result && view === 'sheet'" type="button" class="sheet-button sheet-button-quiet" @click="previewOpen = true">{{ t('common.preview') }}</button>

        <div v-if="running" class="sheet-card sheet-progress-card" role="status" aria-live="polite">
          <div class="sheet-progress-head">
            <h2>{{ phaseTitle }}</h2>
            <button type="button" class="sheet-button sheet-button-quiet" data-agent-id="cancel" @click="cancelRun">
              <UIcon name="i-lucide-circle-stop" aria-hidden="true" />{{ t('common.cancel') }}
            </button>
          </div>
          <p class="sheet-hint">{{ phaseDetail }}</p>
          <!-- Real frame progress while extracting; indeterminate while encoding. -->
          <progress v-if="phase === 'extracting'" class="sheet-progress" :value="progress" max="1" :aria-label="phaseTitle" />
          <progress v-else class="sheet-progress" :aria-label="phaseTitle" />
        </div>
        <p v-else-if="generation === 'cancelled'" class="sheet-status">
          <UIcon name="i-lucide-circle-slash" aria-hidden="true" />
          <span>
            <strong>{{ t('pages.contactSheet.cancelled') }}</strong>
            <span class="sheet-status-detail">{{ t('pages.contactSheet.cancelledBody') }}</span>
          </span>
        </p>
        <p v-else-if="stale" class="sheet-status">
          <UIcon name="i-lucide-refresh-cw" aria-hidden="true" />
          <span>
            <strong>{{ t('pages.contactSheet.staleTitle') }}</strong>
            <span class="sheet-status-detail">{{ t('pages.contactSheet.staleNote') }}</span>
          </span>
        </p>
        <p v-else-if="result" class="sheet-status">
          <UIcon name="i-lucide-circle-check" aria-hidden="true" />
          <span>
            <strong>{{ t('pages.contactSheet.ready') }}</strong>
            <span class="sheet-status-detail">{{ t('pages.contactSheet.readyBody', { frames: result.frames }) }}</span>
          </span>
        </p>
        <p v-else class="sheet-status">
          <UIcon name="i-lucide-info" aria-hidden="true" />
          <span>
            <strong>{{ t('pages.contactSheet.notGenerated') }}</strong>
            <span class="sheet-status-detail">{{ t('pages.contactSheet.notGeneratedBody') }}</span>
          </span>
        </p>
        <p v-if="error" class="sheet-error" role="alert">
          <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ t(error) }}
        </p>

        <div class="sheet-info">
          <div class="sheet-info-header">
            <h2>{{ t('pages.contactSheet.information') }}</h2>
            <button type="button" class="sheet-button sheet-button-quiet" :disabled="reading" :aria-busy="reading" @click="chooseReplacement">
              <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('pages.contactSheet.change') }}
            </button>
            <input ref="replaceInput" data-agent-id="replace-input" class="sheet-replace-input" type="file" tabindex="-1" aria-hidden="true" :accept="ACCEPT" @change="onReplace">
          </div>
          <dl class="sheet-info-list">
            <div class="sheet-info-wide">
              <dt>{{ t('pages.contactSheet.fileName') }}</dt>
              <dd class="sheet-info-name" translate="no" :title="file.name">{{ file.name }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.contactSheet.fileSize') }}</dt>
              <dd>{{ fileSize }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.contactSheet.duration') }}</dt>
              <dd>{{ duration ?? unavailable }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.contactSheet.resolution') }}</dt>
              <dd>{{ resolution ?? unavailable }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.contactSheet.format') }}</dt>
              <dd>{{ container ?? unavailable }}</dd>
            </div>
          </dl>
        </div>
      </div>

      <aside class="sheet-panel" aria-labelledby="contact-sheet-settings">
        <h2 id="contact-sheet-settings">{{ t('pages.contactSheet.settings') }}</h2>

        <fieldset class="sheet-field">
          <legend>{{ t('pages.contactSheet.framesTitle') }}</legend>
          <div class="sheet-segmented">
            <label v-for="count in CONTACT_SHEET_FRAME_COUNTS" :key="count" :data-agent-id="`frames-${count}`" :class="{ selected: frameCount === count }">
              <input v-model="frameCount" :data-agent-id="`option-frames-${count}`" class="sr-only" type="radio" name="contact-sheet-frames" :value="count" :aria-label="tp('common.frameCount', count)">
              <span aria-hidden="true">{{ count }}</span>
            </label>
          </div>
        </fieldset>

        <fieldset class="sheet-field">
          <legend>{{ t('pages.contactSheet.columnsTitle') }}</legend>
          <div class="sheet-segmented">
            <label v-for="count in CONTACT_SHEET_COLUMN_COUNTS" :key="count" :data-agent-id="`columns-${count}`" :class="{ selected: columns === count }">
              <input v-model="columns" :data-agent-id="`option-columns-${count}`" class="sr-only" type="radio" name="contact-sheet-columns" :value="count" :aria-label="tp('pages.contactSheet.columnsCount', count)">
              <span aria-hidden="true">{{ count }}</span>
            </label>
          </div>
        </fieldset>

        <div class="sheet-field">
          <span class="sheet-field-label">{{ t('pages.contactSheet.sampling') }}</span>
          <p class="sheet-readonly">
            <UIcon name="i-lucide-timer" aria-hidden="true" />{{ t('pages.contactSheet.samplingEven') }}
          </p>
          <p class="sheet-hint">{{ t('pages.contactSheet.samplingNote') }}</p>
        </div>

        <div class="sheet-field">
          <label data-agent-id="timestamps" class="sheet-switch">
            <span class="sheet-field-label">{{ t('pages.contactSheet.timestamps') }}</span>
            <input v-model="showTimestamps" data-agent-id="option-timestamps" class="sr-only" type="checkbox" role="switch">
            <span class="sheet-switch-track" aria-hidden="true" />
          </label>
          <p class="sheet-hint">{{ t('pages.contactSheet.timestampsNote') }}</p>
        </div>

        <div class="sheet-field">
          <label data-agent-id="numbers" class="sheet-switch">
            <span class="sheet-field-label">{{ t('pages.contactSheet.numbers') }}</span>
            <input v-model="showNumbers" data-agent-id="option-numbers" class="sr-only" type="checkbox" role="switch">
            <span class="sheet-switch-track" aria-hidden="true" />
          </label>
          <p class="sheet-hint">{{ t('pages.contactSheet.numbersNote') }}</p>
        </div>

        <div class="sheet-field">
          <div class="sheet-slider-header">
            <label for="contact-sheet-spacing">{{ t('pages.contactSheet.spacing') }}</label>
            <span class="sheet-slider-value">{{ t('pages.contactSheet.spacingValue', { value: spacing }) }}</span>
          </div>
          <input
            id="contact-sheet-spacing" v-model.number="spacing"
            data-agent-id="spacing"
            class="sheet-slider"
            type="range"
            min="0"
            :max="CONTACT_SHEET_MAX_SPACING"
            step="1"
            :style="{ '--slider-fill': spacingFill }"
            :aria-valuetext="t('pages.contactSheet.spacingValue', { value: spacing })"
          >
        </div>

        <fieldset class="sheet-field">
          <legend>{{ t('pages.contactSheet.background') }}</legend>
          <div class="sheet-segmented">
            <label data-agent-id="background-black" :class="{ selected: background === 'black' }">
              <input v-model="background" class="sr-only" type="radio" data-agent-id="option-background-black" name="contact-sheet-background" value="black" :aria-label="t('pages.contactSheet.backgroundBlack')">
              <span class="sheet-swatch sheet-swatch-black" aria-hidden="true" />
              <span aria-hidden="true">{{ t('pages.contactSheet.backgroundBlack') }}</span>
            </label>
            <label data-agent-id="background-white" :class="{ selected: background === 'white' }">
              <input v-model="background" class="sr-only" type="radio" data-agent-id="option-background-white" name="contact-sheet-background" value="white" :aria-label="t('pages.contactSheet.backgroundWhite')">
              <span class="sheet-swatch sheet-swatch-white" aria-hidden="true" />
              <span aria-hidden="true">{{ t('pages.contactSheet.backgroundWhite') }}</span>
            </label>
          </div>
        </fieldset>

        <hr class="sheet-divider">

        <h3>{{ t('pages.contactSheet.exportTitle') }}</h3>

        <fieldset class="sheet-field">
          <legend>{{ t('pages.contactSheet.formatTitle') }}</legend>
          <div class="sheet-segmented">
            <label data-agent-id="format-png" :class="{ selected: exportFormat === 'png' }">
              <input v-model="exportFormat" class="sr-only" type="radio" data-agent-id="option-format-png" name="contact-sheet-format" value="png" aria-label="PNG">
              <span aria-hidden="true">PNG</span>
            </label>
            <label data-agent-id="format-jpg" :class="{ selected: exportFormat === 'jpg' }">
              <input v-model="exportFormat" class="sr-only" type="radio" data-agent-id="option-format-jpg" name="contact-sheet-format" value="jpg" aria-label="JPG">
              <span aria-hidden="true">JPG</span>
            </label>
          </div>
        </fieldset>

        <div v-if="exportFormat === 'jpg'" class="sheet-field">
          <div class="sheet-slider-header">
            <label for="contact-sheet-quality">{{ t('pages.contactSheet.quality') }}</label>
            <span class="sheet-slider-value">{{ t('pages.contactSheet.qualityValue', { value: quality }) }}</span>
          </div>
          <input
            id="contact-sheet-quality" v-model.number="quality"
            data-agent-id="quality"
            class="sheet-slider"
            type="range"
            min="40"
            max="100"
            step="1"
            :style="{ '--slider-fill': qualityFill }"
            :aria-valuetext="t('pages.contactSheet.qualityValue', { value: quality })"
          >
          <p class="sheet-hint">{{ t('pages.contactSheet.qualityNote') }}</p>
        </div>

        <div class="sheet-field">
          <span class="sheet-field-label">{{ t('pages.contactSheet.output') }}</span>
          <dl class="sheet-output">
            <div>
              <dt>{{ t('pages.contactSheet.outputName') }}</dt>
              <dd class="sheet-output-name" translate="no" :title="plannedName">{{ plannedName }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.contactSheet.outputSize') }}</dt>
              <dd>{{ outputDimensions ?? unavailable }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.contactSheet.outputFormat') }}</dt>
              <dd>{{ formatLabel }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.contactSheet.outputFileSize') }}</dt>
              <dd>{{ outputFileSize ?? unavailable }}</dd>
            </div>
          </dl>
        </div>

        <div class="sheet-actions">
          <button type="button" class="sheet-button sheet-button-primary" :disabled="!canGenerate" :aria-busy="running" data-agent-id="submit" @click="generate">
            <UIcon name="i-lucide-layout-grid" aria-hidden="true" />{{ running ? t('pages.contactSheet.generating') : t('pages.contactSheet.generate') }}
          </button>
          <p id="contact-sheet-generate-note" class="sheet-hint">{{ t('pages.contactSheet.generateNote') }}</p>
          <button type="button" class="sheet-button sheet-button-secondary" :disabled="!canDownload" aria-describedby="contact-sheet-download-note" :data-agent-id="resultBinding ? 'download' : undefined" v-bind="resultBinding" @click="download">
            <UIcon name="i-lucide-download" aria-hidden="true" />{{ t('pages.contactSheet.download') }}
          </button>
          <p id="contact-sheet-download-note" class="sheet-hint">{{ t(downloadHint) }}</p>
          <p v-if="downloadError" class="sheet-error" role="alert">
            <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ t(downloadError) }}
          </p>
          <span class="sheet-local"><UIcon name="i-lucide-shield-check" aria-hidden="true" />{{ t('common.processedLocally') }}</span>
        </div>
      </aside>
    </section>
    <ToolStory v-if="!isAgentMode" :story="tool.story" />
    <ToolsFacts v-if="!isAgentMode" id="video-contact-sheet" />
    <ToolsGuide v-if="!isAgentMode" id="video-contact-sheet" />
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems" />
  </div>
</template>

<style scoped>
.sheet-tool { --sheet-fit-height: 0px; width: 100%; min-width: 0; max-width: 1080px; margin-inline: auto; }
.sheet-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.sheet-breadcrumb a { transition: color 180ms ease; }
.sheet-breadcrumb a:hover { color: var(--color-primary); }
.sheet-breadcrumb > .iconify { width: 13px; height: 13px; }
.sheet-heading { margin-bottom: 32px; }
.sheet-tool .sheet-heading h1 { margin: 0 0 14px; color: var(--color-on-surface); font-size: 50px; line-height: 1.08; font-weight: 700; letter-spacing: -.035em; overflow-wrap: anywhere; }
.sheet-tool .sheet-heading p { margin: 0; color: var(--color-secondary); font-size: 15px; line-height: 1.6; }
.sheet-entrance { width: 100%; max-width: 960px; margin-inline: auto; }
.sheet-entrance :deep(.file-picker-well) { padding-block: 32px; }
.sheet-tool .sheet-error { display: flex; align-items: flex-start; gap: 7px; margin: 14px 0 0; color: var(--color-error); font-size: 13px; line-height: 20px; }
.sheet-entrance .sheet-error { justify-content: center; text-align: center; }
.sheet-error > .iconify { flex-shrink: 0; width: 16px; height: 16px; margin-top: 2px; }

.sheet-workspace { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: 20px; min-width: 0; }
.sheet-main { min-width: 0; }
.sheet-preview-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; min-width: 0; margin-bottom: 12px; }
.sheet-tool .sheet-preview-header h2 { margin: 0; color: var(--color-on-surface); font-size: 14px; line-height: 20px; font-weight: 600; letter-spacing: -.01em; }
.sheet-replace-input { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

.sheet-stage { position: relative; display: grid; place-items: center; min-width: 0; min-height: 240px; padding: 20px; overflow: hidden; border: 1px solid rgb(255 255 255 / 8%); border-radius: 20px; background: #15191f; box-shadow: 0 4px 16px rgb(15 23 42 / 6%); }
.sheet-stage-video { aspect-ratio: 16 / 9; padding: 0; }
.sheet-video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #0b0d11; }
.sheet-video:focus-visible { outline-offset: -4px; }
.sheet-stage-status { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 24px; color: #cbd5e1; font-size: 13px; line-height: 20px; text-align: center; }
.sheet-stage-failed { gap: 6px; }
.sheet-stage-icon { width: 26px; height: 26px; color: #64748b; }
.sheet-tool .sheet-stage-title { margin: 2px 0 0; color: #f1f5f9; font-size: 15px; line-height: 22px; font-weight: 600; }
.sheet-tool .sheet-stage-detail { margin: 0; max-width: 40ch; color: #94a3b8; font-size: 12px; line-height: 18px; }
.sheet-stage-failed .sheet-button { margin-top: 12px; }
.sheet-spinner { width: 18px; height: 18px; animation: sheet-spin 1s linear infinite; }

/* The encoded sheet: never cropped, never wider than the stage. */
.sheet-result { display: block; width: auto; max-width: 100%; height: auto; margin-inline: auto; border-radius: 6px; }

/* Placeholder sheet. Background and caption colours follow the export setting. */
.sheet-canvas {
  display: grid;
  grid-template-columns: repeat(var(--sheet-columns), minmax(0, 1fr));
  gap: var(--sheet-gap);
  width: 100%;
  max-width: 100%;
  padding: var(--sheet-gap);
  border-radius: 10px;
}
.sheet-canvas-black { background: #000; color: #cbd5e1; }
.sheet-canvas-white { background: #fff; color: #475569; }
.sheet-cell { display: flex; flex-direction: column; min-width: 0; }
.sheet-frame { position: relative; display: block; width: 100%; border-radius: 4px; }
.sheet-canvas-black .sheet-frame { background: #1c222b; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 7%); }
.sheet-canvas-white .sheet-frame { background: #eceef3; box-shadow: inset 0 0 0 1px rgb(15 23 42 / 7%); }
.sheet-frame-number { position: absolute; top: 4px; left: 4px; padding: 1px 5px; border-radius: 4px; background: rgb(0 0 0 / 62%); color: #f8fafc; font-size: 10px; line-height: 14px; font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: .02em; }
.sheet-frame-caption { height: 16px; margin-top: 8px; font-size: 10px; line-height: 16px; font-variant-numeric: tabular-nums; text-align: center; opacity: .6; }

.sheet-tool .sheet-status { display: flex; align-items: flex-start; gap: 8px; margin: 12px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.sheet-status > .iconify { flex-shrink: 0; width: 15px; height: 15px; margin-top: 1px; }
.sheet-status strong { color: var(--color-on-surface); font-weight: 500; }
.sheet-status-detail { display: block; }

.sheet-info { margin-top: 16px; padding: 18px 20px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 18px; background: white; box-shadow: 0 2px 8px rgb(15 23 42 / 3%); }
.sheet-info-header { display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; min-width: 0; margin-bottom: 14px; }
.sheet-tool .sheet-info-header h2 { margin: 0; color: var(--color-on-surface); font-size: 14px; line-height: 20px; font-weight: 600; letter-spacing: -.01em; }
.sheet-info-header .sheet-button { flex: 0 0 auto; }
.sheet-info-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 12px 20px; margin: 0; }
.sheet-info-wide { grid-column: 1 / -1; }
.sheet-info-list dt { color: var(--color-secondary); font-size: 11px; line-height: 16px; }
.sheet-info-list dd { margin: 2px 0 0; min-width: 0; color: var(--color-on-surface); font-size: 13px; line-height: 18px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.sheet-info-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.sheet-panel { display: flex; flex-direction: column; gap: 18px; min-width: 0; padding: 20px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 20px; background: white; box-shadow: 0 2px 8px rgb(15 23 42 / 3%); }
.sheet-tool .sheet-panel h2 { margin: 0; color: var(--color-on-surface); font-size: 16px; line-height: 24px; font-weight: 600; letter-spacing: -.01em; }
.sheet-tool .sheet-panel h3 { margin: 0; color: var(--color-on-surface); font-size: 14px; line-height: 20px; font-weight: 600; letter-spacing: -.01em; }
.sheet-field { min-width: 0; margin: 0; padding: 0; border: 0; }
.sheet-field legend { padding: 0; margin-bottom: 8px; color: var(--color-on-surface); font-size: 13px; line-height: 20px; font-weight: 500; }
.sheet-field-label { display: block; margin-bottom: 8px; color: var(--color-on-surface); font-size: 13px; line-height: 20px; font-weight: 500; }
.sheet-tool .sheet-hint { margin: 8px 0 0; color: var(--color-secondary); font-size: 11px; line-height: 17px; }
.sheet-readonly { display: flex; align-items: center; gap: 7px; margin: 0; padding: 9px 12px; border-radius: 10px; background: var(--color-surface-container-low); color: var(--color-on-surface-variant); font-size: 12px; line-height: 18px; }
.sheet-readonly > .iconify { flex-shrink: 0; width: 15px; height: 15px; color: var(--color-secondary); }

.sheet-segmented { display: flex; gap: 3px; padding: 3px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 10px; background: #f4f5f9; }
.sheet-segmented label { position: relative; display: flex; align-items: center; justify-content: center; flex: 1; gap: 6px; min-width: 0; min-height: 34px; padding: 5px 6px; border-radius: 8px; color: var(--color-secondary); font-size: 12px; line-height: 18px; font-weight: 500; font-variant-numeric: tabular-nums; cursor: pointer; transition: color 180ms ease, background-color 180ms ease, box-shadow 180ms ease; }
.sheet-segmented label.selected { background: white; color: var(--color-primary); box-shadow: 0 1px 3px rgb(15 23 42 / 8%); }
.sheet-segmented label:has(input:focus-visible) { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
/* The preview header toggle sits next to a title, so it keeps its intrinsic width. */
.sheet-segmented-compact { flex: 0 0 auto; }
.sheet-segmented-compact label { flex: 0 0 auto; padding-inline: 11px; }
.sheet-swatch { width: 12px; height: 12px; border-radius: 3px; box-shadow: inset 0 0 0 1px rgb(15 23 42 / 16%); }
.sheet-swatch-black { background: #000; }
.sheet-swatch-white { background: #fff; }

.sheet-switch { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; cursor: pointer; }
.sheet-switch .sheet-field-label { margin-bottom: 0; }
.sheet-switch-track { position: relative; flex: 0 0 auto; width: 38px; height: 22px; border-radius: 99px; background: #d8dbe4; transition: background-color 180ms ease; }
.sheet-switch-track::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: white; box-shadow: 0 1px 3px rgb(15 23 42 / 20%); transition: transform 180ms ease; }
.sheet-switch input:checked + .sheet-switch-track { background: var(--color-primary-container); }
.sheet-switch input:checked + .sheet-switch-track::after { transform: translateX(16px); }
.sheet-switch:has(input:focus-visible) .sheet-switch-track { outline: 2px solid var(--color-primary-container); outline-offset: 3px; }

.sheet-slider-header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 2px; }
.sheet-slider-header label { color: var(--color-on-surface); font-size: 13px; line-height: 20px; font-weight: 500; }
.sheet-slider-value { color: var(--color-secondary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; }
.sheet-slider { display: block; width: 100%; height: 28px; margin: 0; appearance: none; -webkit-appearance: none; background: transparent; cursor: pointer; }
.sheet-slider::-webkit-slider-runnable-track { height: 5px; border-radius: 99px; background: linear-gradient(to right, var(--color-primary-container) var(--slider-fill), #e6e8ef var(--slider-fill)); }
.sheet-slider::-webkit-slider-thumb { width: 16px; height: 16px; margin-top: -5.5px; border: 1px solid #d4d7e1; border-radius: 50%; appearance: none; -webkit-appearance: none; background: white; box-shadow: 0 1px 4px rgb(15 23 42 / 14%); }
.sheet-slider::-moz-range-track { height: 5px; border-radius: 99px; background: #e6e8ef; }
.sheet-slider::-moz-range-progress { height: 5px; border-radius: 99px; background: var(--color-primary-container); }
.sheet-slider::-moz-range-thumb { width: 14px; height: 14px; border: 1px solid #d4d7e1; border-radius: 50%; background: white; box-shadow: 0 1px 4px rgb(15 23 42 / 14%); }
.sheet-slider:focus-visible { border-radius: 4px; outline-offset: 3px; }

.sheet-divider { margin: 2px 0; border: 0; border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); }
.sheet-output { display: grid; gap: 8px; margin: 0; }
.sheet-output > div { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; align-items: baseline; }
.sheet-output dt { min-width: 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.sheet-output dd { margin: 0; min-width: 0; color: var(--color-on-surface); font-size: 12px; line-height: 18px; font-weight: 500; font-variant-numeric: tabular-nums; text-align: right; overflow-wrap: anywhere; }
.sheet-output-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.sheet-actions { display: flex; flex-direction: column; gap: 6px; margin-top: 2px; }
.sheet-actions .sheet-hint { margin: 0 0 8px; }
.sheet-local { display: inline-flex; align-items: center; justify-content: center; gap: 6px; margin-top: 6px; color: var(--color-secondary); font-size: 11px; line-height: 16px; }
.sheet-local > .iconify { width: 14px; height: 14px; }

.sheet-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; width: 100%; min-width: 0; min-height: 44px; padding: 9px 14px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--color-secondary); font: inherit; font-size: 13px; font-weight: 500; line-height: 20px; text-align: center; white-space: normal; overflow-wrap: anywhere; transition: background-color 180ms ease, color 180ms ease; }
.sheet-button > .iconify { flex-shrink: 0; width: 17px; height: 17px; }
.sheet-button:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.sheet-button-primary { min-height: 46px; color: white; background: var(--color-primary-container); box-shadow: 0 1px 2px rgb(79 70 229 / 10%); }
.sheet-button-primary:hover:not(:disabled) { background: var(--color-primary); }
.sheet-button-primary:disabled { color: color-mix(in srgb, var(--color-primary-container) 55%, white); background: color-mix(in srgb, var(--color-primary-container) 28%, white); box-shadow: none; }
.sheet-button-secondary { width: auto; color: var(--color-on-surface-variant); border-color: color-mix(in srgb, var(--color-outline-variant) 70%, transparent); background: white; }
.sheet-button-secondary:hover:not(:disabled) { background: var(--color-surface-container-low); }
.sheet-button-secondary:disabled { opacity: .6; }
.sheet-button-quiet { width: auto; min-height: 36px; padding: 6px 8px; font-size: 12px; }
.sheet-button-quiet:hover:not(:disabled) { color: var(--color-on-surface); background: var(--color-surface-container-low); }
.sheet-button:disabled { cursor: default; }

.sheet-card { margin-top: 24px; padding: 20px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 20px; background: white; box-shadow: 0 2px 8px rgb(15 23 42 / 3%); }
.sheet-progress-card { margin-top: 12px; padding: 16px 20px; }
.sheet-progress-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.sheet-progress-head .sheet-button { width: auto; }
.sheet-tool .sheet-card h2 { margin: 0 0 12px; color: var(--color-on-surface); font-size: 17px; line-height: 24px; font-weight: 600; letter-spacing: -.015em; }
.sheet-progress-head h2 { margin: 0; }
.sheet-progress { display: block; width: 100%; height: 5px; margin: 14px 0 0; border: 0; border-radius: 99px; overflow: hidden; appearance: none; background: var(--color-surface-container-low); }
.sheet-progress::-webkit-progress-bar { background: var(--color-surface-container-low); }
.sheet-progress::-webkit-progress-value { background: var(--color-primary-container); border-radius: 99px; }
.sheet-progress::-moz-progress-bar { background: var(--color-primary-container); }

@media (min-width: 960px) {
  /* Height budget for the preview, used to scale a tall sheet down instead of
     stretching the page. Only applied once the two-column layout is active. */
  .sheet-tool { --sheet-fit-height: clamp(320px, calc(100svh - 420px), 620px); }
  .sheet-workspace { grid-template-columns: minmax(0, 65fr) minmax(300px, 35fr); gap: 24px; }
  .sheet-canvas { width: min(100%, max(280px, calc(var(--sheet-fit-coefficient) * var(--sheet-fit-height) + var(--sheet-fit-offset) * 1px))); }
  .sheet-panel { padding: 22px; }
}
@media (max-width: 959px) {
  .sheet-stage { min-height: 200px; padding: 14px; }
  .sheet-stage-video { aspect-ratio: auto; height: clamp(240px, 56vw, 420px); padding: 0; }
}
@media (max-width: 639px) {
  .sheet-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .sheet-tool .sheet-heading h1 { font-size: 36px; line-height: 1.1; }
  .sheet-heading { margin-bottom: 28px; }
  .sheet-tool .sheet-heading p { font-size: 14px; }
  .sheet-entrance :deep(.file-picker-well) { padding-block: 24px; }
  .sheet-stage { border-radius: 18px; }
  .sheet-info { padding: 16px; border-radius: 16px; }
  .sheet-info-header { flex-wrap: wrap; }
  .sheet-panel { padding: 18px; }
  .sheet-button-quiet { min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  .sheet-breadcrumb a, .sheet-segmented label, .sheet-switch-track, .sheet-switch-track::after, .sheet-button { transition: none; }
  .sheet-spinner { animation: none; }
}
@keyframes sheet-spin { to { transform: rotate(360deg); } }
</style>
