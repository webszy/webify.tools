<script setup lang="ts">
import type { CropRect } from '~/processing/image-crop/geometry'
import { formatImageBytes } from '~/processing/image-compression/image'
import { ProcessingError } from '~/processing/errors'
import type { VideoMetadata } from '~/processing/video-frame-extractor/types'
import { readVideoMetadata } from '~/processing/video-frame-extractor/video'
import { isSupportedVideoSelection } from '~/processing/video-mute/accept'
import { detectVideoContainer, formatVideoDuration, type VideoContainer } from '~/processing/video-mute/inspect'
import { FrameCapturer, type CapturedFrame } from '~/processing/video-thumbnail/capture'
import { dragCrop, exportRect, initialCrop, sourceBounds, thumbnailOutputSize, THUMBNAIL_RATIOS } from '~/processing/video-thumbnail/crop'
import { encodeThumbnail } from '~/processing/video-thumbnail/encode'
import { ThumbnailError } from '~/processing/video-thumbnail/errors'
import { thumbnailFilename } from '~/processing/video-thumbnail/filename'
import { releaseCanvas, renderThumbnail } from '~/processing/video-thumbnail/render'
import { TITLE_MAX_LENGTH } from '~/processing/video-thumbnail/text'
import type { ThumbnailAspect, ThumbnailTitle } from '~/processing/video-thumbnail/types'

definePageMeta({ layout: 'default' })
const { t, localePath } = useI18n()
const tool = useLocalizedTool('video-thumbnail')
const category = useCategoryCopy('video-tools')
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })
useBreadcrumbStructuredData(() => [
  { name: t('common.home'), path: localePath('/') },
  { name: category.value.name, path: localePath('/video-tools') },
  { name: tool.value.name, path: localePath('/video-tools/video-thumbnail') },
])

const ACCEPT = 'video/mp4,video/webm,.mp4,.webm'
const FALLBACK_RATIO = 16 / 9
const TITLE_LIMIT = TITLE_MAX_LENGTH
const RATIOS = THUMBNAIL_RATIOS
type Stage = 'loading' | 'ready' | 'preview-error'
type Generation = 'idle' | 'processing' | 'ready' | 'cancelled'
interface ThumbnailResult { url: string, name: string, width: number, height: number, size: number, key: string }

const file = shallowRef<File | null>(null)
const metadata = shallowRef<VideoMetadata | null>(null)
const container = shallowRef<VideoContainer | undefined>(undefined)
const stage = ref<Stage>('loading')
const reading = ref(false)
const previewUrl = ref('')
const previewError = ref('')
const error = ref('')
const scrubTime = ref(0)
const scrubbing = ref(false)
const selectedTime = ref<number | null>(null)
const frame = shallowRef<CapturedFrame | null>(null)
const crop = shallowRef<CropRect | null>(null)
const frameRevision = ref(0)
const capturing = ref(false)
const renderError = ref('')
const aspect = ref<ThumbnailAspect>('16:9')
const titleEnabled = ref(false)
const titleText = ref('')
const titlePosition = ref<ThumbnailTitle['position']>('bottom')
const titleColor = ref<ThumbnailTitle['color']>('white')
const titleSize = ref<ThumbnailTitle['size']>('large')
const exportFormat = ref<'png' | 'jpg'>('png')
const quality = ref(90)
const generation = ref<Generation>('idle')
const result = shallowRef<ThumbnailResult | null>(null)
const previewOpen = ref(false)
const videoEl = useTemplateRef<HTMLVideoElement>('videoEl')
const previewCanvas = useTemplateRef<HTMLCanvasElement>('previewCanvas')
const replaceInput = useTemplateRef<HTMLInputElement>('replaceInput')
const capturer = new FrameCapturer()
let loadToken = 0
let controller: AbortController | undefined
let captureToken = 0
let captureController: AbortController | undefined
let runToken = 0
let runController: AbortController | undefined
let drag: { id: number, x: number, y: number, rect: CropRect, scaleX: number, scaleY: number } | undefined

const fileSize = computed(() => file.value ? formatImageBytes(file.value.size) : '')
const durationSeconds = computed(() => metadata.value?.duration ?? 0)
const unavailable = computed(() => t('pages.thumbnail.unavailable'))
const durationLabel = computed(() => metadata.value ? formatVideoDuration(metadata.value.duration) : undefined)
const resolutionLabel = computed(() => metadata.value ? `${metadata.value.videoWidth} × ${metadata.value.videoHeight}` : undefined)
const sourceRatio = computed(() => metadata.value ? metadata.value.videoWidth / metadata.value.videoHeight : FALLBACK_RATIO)
const activeRatio = computed(() => aspect.value === 'original' ? sourceRatio.value : RATIOS[aspect.value])
const ratioLabel = computed(() => aspect.value === 'original' ? t('pages.thumbnail.aspectOriginal') : aspect.value)
const scrubFill = computed(() => `${durationSeconds.value > 0 ? (scrubTime.value / durationSeconds.value) * 100 : 0}%`)
const qualityFill = computed(() => `${((quality.value - 40) / 60) * 100}%`)
const titleRemaining = computed(() => TITLE_LIMIT - titleText.value.length)
const title = computed<ThumbnailTitle>(() => ({ enabled: titleEnabled.value, text: titleText.value, position: titlePosition.value, color: titleColor.value, size: titleSize.value }))
const exportKey = computed(() => JSON.stringify([frameRevision.value, crop.value, title.value, exportFormat.value, exportFormat.value === 'jpg' ? quality.value : null]))
const stale = useStaleResult(result, output => output.key !== exportKey.value)
const running = computed(() => generation.value === 'processing')
const canGenerate = computed(() => Boolean(frame.value && crop.value) && stage.value === 'ready' && !reading.value && !capturing.value && !running.value && !renderError.value)
const canDownload = computed(() => Boolean(result.value) && !stale.value && !running.value && !capturing.value && !reading.value)
const formatLabel = computed(() => exportFormat.value === 'png' ? 'PNG' : 'JPG')
const plannedName = computed(() => thumbnailFilename(file.value?.name ?? '', exportFormat.value))
const outputSize = computed(() => result.value && !stale.value ? `${result.value.width} × ${result.value.height}` : unavailable.value)
const outputBytes = computed(() => result.value && !stale.value ? formatImageBytes(result.value.size) : unavailable.value)
const previewItems = computed(() => result.value ? [{ src: result.value.url, label: result.value.name, alt: previewAlt.value }] : [])
const titleSummary = computed(() => selectedTime.value === null ? t('pages.thumbnail.noFrameSelected') : t('pages.thumbnail.selectedTime', { time: formatTimecode(selectedTime.value) }))
const previewAlt = computed(() => t('pages.thumbnail.previewAlt', { time: formatTimecode(selectedTime.value ?? 0), ratio: ratioLabel.value }))
const cropLabel = computed(() => t('pages.thumbnail.cropWindow', { ratio: ratioLabel.value }))
const cropWindow = computed(() => {
  const bounds = frame.value
  const rect = crop.value
  if (bounds && rect) return { width: `${rect.width / bounds.width * 100}%`, height: `${rect.height / bounds.height * 100}%`, left: `${rect.x / bounds.width * 100}%`, top: `${rect.y / bounds.height * 100}%`, transform: 'none' }
  const source = sourceRatio.value
  const target = activeRatio.value
  return target < source ? { width: `${target / source * 100}%`, height: '100%' } : { width: '100%', height: `${source / target * 100}%` }
})
const aspectOptions = computed(() => [
  { value: 'original' as const, label: t('pages.thumbnail.aspectOriginal'), ratio: sourceRatio.value },
  { value: '16:9' as const, label: '16:9', ratio: RATIOS['16:9'] },
  { value: '9:16' as const, label: '9:16', ratio: RATIOS['9:16'] },
  { value: '1:1' as const, label: '1:1', ratio: RATIOS['1:1'] },
].map(option => ({ ...option, icon: ratioIcon(option.ratio) })))
const positionOptions = computed(() => ['top', 'center', 'bottom'].map(value => ({ value, label: t(`pages.thumbnail.pos${value[0]!.toUpperCase()}${value.slice(1)}`) })))
const sizeOptions = computed(() => ['small', 'medium', 'large'].map(value => ({ value, label: t(`pages.thumbnail.size${value[0]!.toUpperCase()}${value.slice(1)}`) })))

function formatTimecode(seconds: number) {
  const total = Math.floor(Math.max(0, Number.isFinite(seconds) ? seconds : 0) * 100) / 100
  const whole = Math.floor(total)
  const minutes = String(Math.floor(whole / 60) % 60).padStart(2, '0')
  const rest = (total % 60).toFixed(2).padStart(5, '0')
  const hours = Math.floor(whole / 3600)
  return hours ? `${hours}:${minutes}:${rest}` : `${minutes}:${rest}`
}
function ratioIcon(ratio: number) {
  return ratio >= 1 ? { width: '18px', height: `${18 / ratio}px` } : { width: `${18 * ratio}px`, height: '18px' }
}
function releasePreview() {
  videoEl.value?.pause()
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = ''
}
function releaseResult() {
  previewOpen.value = false
  if (result.value) URL.revokeObjectURL(result.value.url)
  result.value = null
}
function invalidateEncoding() {
  runToken++
  runController?.abort()
  runController = undefined
  if (running.value) generation.value = 'idle'
}
function releaseFrame() {
  captureToken++
  captureController?.abort()
  captureController = undefined
  capturing.value = false
  capturer.dispose()
  frame.value?.dispose()
  frame.value = null
  crop.value = null
  drag = undefined
  releaseCanvas(previewCanvas.value)
  renderError.value = ''
  selectedTime.value = null
  invalidateEncoding()
}
function failureKey(cause: unknown) {
  if (cause instanceof ThumbnailError && cause.reason === 'title-too-long') return 'pages.thumbnail.titleTooLong'
  if (cause instanceof ThumbnailError && ['encode', 'empty', 'mime', 'decode'].includes(cause.reason)) return 'pages.thumbnail.exportFailed'
  return 'pages.thumbnail.frameUnavailable'
}
function drawPreview() {
  const current = frame.value
  const rect = crop.value
  const canvas = previewCanvas.value
  if (!current || !rect || !canvas) return
  try {
    const area = exportRect(rect, sourceBounds(current.width, current.height))
    renderThumbnail(canvas, { source: current.image, crop: area, ...thumbnailOutputSize(area), title: title.value })
    renderError.value = ''
  }
  catch (cause) { renderError.value = failureKey(cause) }
}
watch([frame, crop, title, previewCanvas], drawPreview, { flush: 'post' })
watch(exportKey, () => { invalidateEncoding(); error.value = '' }, { flush: 'sync' })
watch(aspect, () => {
  if (frame.value) crop.value = initialCrop(sourceBounds(frame.value.width, frame.value.height), aspect.value)
}, { flush: 'sync' })
function onTimeUpdate() {
  if (videoEl.value && !scrubbing.value) scrubTime.value = videoEl.value.currentTime
}
function onScrub(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const value = Number(input.value)
  if (!Number.isFinite(value)) return
  scrubTime.value = value
  if (videoEl.value) { videoEl.value.pause(); videoEl.value.currentTime = value }
}
async function selectFrame() {
  const element = videoEl.value
  const selected = file.value
  if (!element || !selected || stage.value !== 'ready' || reading.value) return
  element.pause()
  invalidateEncoding()
  releaseResult()
  const time = Number.isFinite(element.currentTime) ? Math.max(0, element.currentTime) : 0
  const token = ++captureToken
  captureController?.abort()
  const current = new AbortController()
  captureController = current
  frame.value?.dispose()
  frame.value = null
  crop.value = null
  selectedTime.value = time
  capturing.value = true
  renderError.value = ''
  generation.value = 'idle'
  try {
    const captured = await capturer.capture(selected, time, current.signal)
    if (token !== captureToken || current.signal.aborted) { captured.dispose(); return }
    frame.value = captured
    frameRevision.value++
    crop.value = initialCrop(sourceBounds(captured.width, captured.height), aspect.value)
  }
  catch (cause) {
    if (token === captureToken && !current.signal.aborted) renderError.value = failureKey(cause)
  }
  finally {
    if (token === captureToken) { capturing.value = false; captureController = undefined }
  }
}
function startDrag(event: PointerEvent) {
  const canvas = event.currentTarget
  if (!(canvas instanceof HTMLCanvasElement) || !crop.value || !frame.value || aspect.value === 'original' || event.button !== 0) return
  const box = canvas.getBoundingClientRect()
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, rect: crop.value, scaleX: crop.value.width / box.width, scaleY: crop.value.height / box.height }
  canvas.setPointerCapture(event.pointerId)
  event.preventDefault()
}
function moveDrag(event: PointerEvent) {
  if (!drag || drag.id !== event.pointerId || !frame.value) return
  crop.value = dragCrop(drag.rect, (event.clientX - drag.x) * drag.scaleX, (event.clientY - drag.y) * drag.scaleY, sourceBounds(frame.value.width, frame.value.height))
}
function moveCrop(event: KeyboardEvent) {
  if (!crop.value || !frame.value || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
  event.preventDefault()
  const step = (event.shiftKey ? 10 : 1) * Math.max(1, Math.round(Math.min(crop.value.width, crop.value.height) / 100))
  crop.value = dragCrop(crop.value, event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0, event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0, sourceBounds(frame.value.width, frame.value.height))
}
async function generate() {
  if (!canGenerate.value || !previewCanvas.value) return
  drawPreview()
  if (renderError.value) return
  const token = ++runToken
  const current = new AbortController()
  runController = current
  const key = exportKey.value
  const name = plannedName.value
  releaseResult()
  generation.value = 'processing'
  error.value = ''
  try {
    const encoded = await encodeThumbnail(previewCanvas.value, exportFormat.value, quality.value, current.signal)
    if (token !== runToken || current.signal.aborted || key !== exportKey.value) return
    result.value = { url: URL.createObjectURL(encoded.blob), name, width: encoded.width, height: encoded.height, size: encoded.blob.size, key }
    generation.value = 'ready'
  }
  catch (cause) {
    if (token === runToken && !current.signal.aborted) { error.value = failureKey(cause); generation.value = 'idle' }
  }
  finally { if (token === runToken) runController = undefined }
}
function cancelGeneration() {
  if (capturing.value) releaseFrame()
  invalidateEncoding()
  generation.value = 'cancelled'
}
function download() {
  if (!result.value || !canDownload.value) return
  const link = document.createElement('a')
  link.href = result.value.url
  link.download = result.value.name
  document.body.append(link)
  try { link.click() }
  catch { error.value = 'pages.thumbnail.downloadFailed' }
  finally { link.remove() }
}
function errorKey(cause: unknown) {
  if (cause instanceof ProcessingError && cause.code === 'unsupported-format') return 'pages.thumbnail.unsupportedFormat'
  return 'pages.thumbnail.unreadable'
}
async function loadVideo(selected: File) {
  if (!isSupportedVideoSelection(selected)) { error.value = 'pages.thumbnail.unsupported'; return }
  const token = ++loadToken
  controller?.abort()
  releaseFrame()
  releaseResult()
  generation.value = 'idle'
  const current = new AbortController()
  controller = current
  error.value = ''
  const initial = !file.value
  if (initial) { file.value = selected; metadata.value = null; container.value = undefined; previewError.value = ''; stage.value = 'loading' }
  reading.value = true
  let detected: VideoContainer | undefined
  try {
    detected = await detectVideoContainer(selected)
    if (token !== loadToken) return
    if (detected !== 'MP4' && detected !== 'WebM') throw new ProcessingError('unsupported-format', 'Choose an MP4 or WebM video.')
    const info = await readVideoMetadata(selected, current.signal)
    if (token !== loadToken) return
    releasePreview()
    file.value = selected
    metadata.value = info
    container.value = detected
    previewUrl.value = URL.createObjectURL(selected)
    stage.value = 'ready'
    previewError.value = ''
    scrubTime.value = 0
    scrubbing.value = false
    generation.value = 'idle'
  }
  catch (cause) {
    if (token !== loadToken || current.signal.aborted) return
    if (initial) { container.value = detected; previewError.value = errorKey(cause); stage.value = 'preview-error' }
    else error.value = errorKey(cause)
  }
  finally { if (token === loadToken) { reading.value = false; controller = undefined } }
}
function onSelect(files: File[]) { if (files[0]) void loadVideo(files[0]) }
function onInvalid() { error.value = 'pages.thumbnail.unsupported' }
function chooseReplacement() { if (!reading.value) replaceInput.value?.click() }
function onReplace(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const selected = input.files?.[0]
  input.value = ''
  if (selected) void loadVideo(selected)
}
function onPreviewError(event: Event) {
  const element = event.currentTarget
  if (!(element instanceof HTMLVideoElement) || stage.value !== 'ready') return
  if ((element.currentSrc || element.getAttribute('src') || '') !== previewUrl.value) return
  previewError.value = 'pages.thumbnail.unsupportedFormat'
  stage.value = 'preview-error'
}
function reset() {
  loadToken++
  controller?.abort()
  controller = undefined
  releaseFrame()
  releaseResult()
  releasePreview()
  file.value = null
  metadata.value = null
  container.value = undefined
  previewError.value = ''
  error.value = ''
  reading.value = false
  stage.value = 'loading'
  scrubTime.value = 0
  scrubbing.value = false
  titleEnabled.value = false
  titleText.value = ''
  generation.value = 'idle'
}
onBeforeUnmount(reset)
</script>

<template>
  <div class="thumb-tool">
    <nav :aria-label="t('common.breadcrumb')" class="thumb-breadcrumb">
      <NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <NuxtLink :to="localePath('/video-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>
    <header class="thumb-heading">
      <ToolsPageTitle><h1>{{ tool.name }}</h1></ToolsPageTitle>
      <p>{{ t('pages.thumbnail.lead') }}</p>
    </header>

    <div v-if="!file" class="thumb-entrance">
      <FilePicker
        :accept="ACCEPT"
        :primary-text="t('pages.thumbnail.drop')"
        :secondary-text="t('pages.thumbnail.browse')"
        :detail-text="t('pages.thumbnail.formats')"
        :trust-text="t('pages.thumbnail.private')"
        :multiple="false"
        :local-only="true"
        @select="onSelect"
        @invalid="onInvalid"
      />
      <p v-if="error" class="thumb-error" role="alert">
        <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ t(error) }}
      </p>
    </div>

    <section v-else class="thumb-workspace" :aria-label="t('pages.thumbnail.workspace')">
      <div class="thumb-main">
        <div class="thumb-card">
          <div class="thumb-card-head">
            <h2>{{ t('pages.thumbnail.frameSelection') }}</h2>
          </div>

          <div class="thumb-stage">
            <div v-if="stage === 'loading'" class="thumb-stage-status" role="status">
              <UIcon class="thumb-spinner" name="i-lucide-loader-circle" aria-hidden="true" />
              <span>{{ t('pages.thumbnail.reading') }}</span>
            </div>
            <div v-else-if="stage === 'preview-error'" class="thumb-stage-status thumb-stage-failed">
              <UIcon class="thumb-stage-icon" name="i-lucide-video-off" aria-hidden="true" />
              <p class="thumb-stage-title">{{ t('pages.thumbnail.previewUnavailable') }}</p>
              <p class="thumb-stage-detail">{{ t(previewError || 'pages.thumbnail.previewUnavailableBody') }}</p>
              <button type="button" class="thumb-button thumb-button-secondary" @click="chooseReplacement">
                {{ t('pages.thumbnail.change') }}
              </button>
            </div>
            <video
              v-else
              ref="videoEl"
              class="thumb-video"
              :src="previewUrl || undefined"
              :aria-label="t('pages.thumbnail.previewLabel', { name: file.name })"
              preload="metadata"
              controls
              playsinline
              @timeupdate="onTimeUpdate"
              @seeking="onTimeUpdate"
              @seeked="onTimeUpdate"
              @error="onPreviewError"
            />
          </div>

          <div class="thumb-scrub">
            <input
              class="thumb-slider"
              type="range"
              min="0"
              :max="durationSeconds || 0"
              step="0.1"
              :value="scrubTime"
              :disabled="stage !== 'ready'"
              :style="{ '--slider-fill': scrubFill }"
              :aria-label="t('pages.thumbnail.scrubLabel')"
              :aria-valuetext="formatTimecode(scrubTime)"
              @pointerdown="scrubbing = true"
              @pointerup="scrubbing = false"
              @pointercancel="scrubbing = false"
              @blur="scrubbing = false"
              @input="onScrub"
            >
            <div class="thumb-scrub-times">
              <span class="sr-only">{{ t('pages.thumbnail.currentTime') }}</span>
              <time>{{ formatTimecode(scrubTime) }}</time>
              <span aria-hidden="true">/</span>
              <time>{{ formatTimecode(durationSeconds) }}</time>
            </div>
            <div class="thumb-scrub-actions">
              <button
                type="button"
                class="thumb-button thumb-button-primary"
                :disabled="stage !== 'ready'"
                @click="selectFrame"
              >
                <UIcon name="i-lucide-image" aria-hidden="true" />{{ t('pages.thumbnail.selectFrame') }}
              </button>
              <p class="thumb-selected" :class="{ 'thumb-selected-empty': selectedTime === null }" role="status">
                {{ titleSummary }}
              </p>
            </div>
          </div>
        </div>

        <div class="thumb-card">
          <div class="thumb-card-head">
            <h2>{{ t('pages.thumbnail.thumbnailPreview') }}</h2>
            <span class="thumb-chip">{{ ratioLabel }}</span>
          </div>
          <div class="thumb-frame-stage">
            <p v-if="selectedTime === null" class="thumb-frame-empty">
              <UIcon name="i-lucide-image" aria-hidden="true" />
              <span>{{ t('pages.thumbnail.previewEmpty') }}</span>
            </p>
            <div v-else class="thumb-frame" :style="{ '--thumb-ratio': activeRatio }">
              <canvas
                v-if="frame"
                ref="previewCanvas"
                class="thumb-frame-canvas"
                role="img"
                :aria-label="previewAlt"
                aria-describedby="thumb-crop-help"
                tabindex="0"
                @pointerdown="startDrag"
                @pointermove="moveDrag"
                @pointerup="drag = undefined"
                @pointercancel="drag = undefined"
                @lostpointercapture="drag = undefined"
                @keydown="moveCrop"
              />
              <p v-if="capturing" class="thumb-frame-status" role="status">{{ t('pages.thumbnail.frameLoading') }}</p>
            </div>
          </div>
          <p class="thumb-hint">{{ t('pages.thumbnail.previewNote') }}</p>
        </div>

        <div class="thumb-info">
          <div class="thumb-info-header">
            <h2>{{ t('pages.thumbnail.information') }}</h2>
            <button type="button" class="thumb-button thumb-button-quiet" :disabled="reading" :aria-busy="reading" @click="chooseReplacement">
              <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('pages.thumbnail.change') }}
            </button>
            <input ref="replaceInput" class="thumb-replace-input" type="file" tabindex="-1" aria-hidden="true" :accept="ACCEPT" @change="onReplace">
          </div>
          <dl class="thumb-info-list">
            <div class="thumb-info-wide">
              <dt>{{ t('pages.thumbnail.fileName') }}</dt>
              <dd class="thumb-info-name" translate="no" :title="file.name">{{ file.name }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.thumbnail.fileSize') }}</dt>
              <dd>{{ fileSize }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.thumbnail.duration') }}</dt>
              <dd>{{ durationLabel ?? unavailable }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.thumbnail.resolution') }}</dt>
              <dd>{{ resolutionLabel ?? unavailable }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.thumbnail.format') }}</dt>
              <dd>{{ container ?? unavailable }}</dd>
            </div>
          </dl>
        </div>

        <p v-if="error || renderError" class="thumb-error" role="alert">
          <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ t(error || renderError) }}
        </p>
      </div>

      <aside class="thumb-panel" aria-labelledby="thumb-settings">
        <h2 id="thumb-settings">{{ t('pages.thumbnail.settings') }}</h2>

        <fieldset class="thumb-field">
          <legend>{{ t('pages.thumbnail.aspectTitle') }}</legend>
          <div class="thumb-ratio-grid">
            <label v-for="option in aspectOptions" :key="option.value" :class="{ selected: aspect === option.value }">
              <input v-model="aspect" class="sr-only" type="radio" name="thumb-aspect" :value="option.value">
              <span class="thumb-ratio-icon" aria-hidden="true" :style="option.icon" />
              <span>{{ option.label }}</span>
            </label>
          </div>
          <p class="thumb-hint">{{ t('pages.thumbnail.aspectNote') }}</p>
        </fieldset>

        <div class="thumb-field">
          <span class="thumb-field-label">{{ t('pages.thumbnail.cropTitle') }}</span>
          <div class="thumb-crop" role="img" :aria-label="cropLabel">
            <div class="thumb-crop-source" :style="{ aspectRatio: sourceRatio }">
              <div class="thumb-crop-window" :style="cropWindow">
                <span class="thumb-crop-guide thumb-crop-guide-x" aria-hidden="true" />
                <span class="thumb-crop-guide thumb-crop-guide-y" aria-hidden="true" />
              </div>
            </div>
          </div>
          <p id="thumb-crop-help" class="thumb-hint">{{ t('pages.thumbnail.cropNote') }}</p>
        </div>

        <hr class="thumb-divider">

        <h3>{{ t('pages.thumbnail.textTitle') }}</h3>
        <div class="thumb-field">
          <label class="thumb-switch">
            <span class="thumb-field-label">{{ t('pages.thumbnail.addTitle') }}</span>
            <input v-model="titleEnabled" class="sr-only" type="checkbox" role="switch">
            <span class="thumb-switch-track" aria-hidden="true" />
          </label>
          <p class="thumb-hint">{{ t('pages.thumbnail.addTitleNote') }}</p>
        </div>

        <template v-if="titleEnabled">
          <div class="thumb-field">
            <label class="thumb-field-label" for="thumb-title-input">{{ t('pages.thumbnail.titleText') }}</label>
            <input
              id="thumb-title-input"
              v-model="titleText"
              class="thumb-input"
              type="text"
              :maxlength="TITLE_LIMIT"
              :placeholder="t('pages.thumbnail.titlePlaceholder')"
              autocomplete="off"
              aria-describedby="thumb-title-count"
            >
            <p id="thumb-title-count" class="thumb-hint">{{ t('pages.thumbnail.titleCount', { count: titleRemaining }) }}</p>
          </div>

          <fieldset class="thumb-field">
            <legend>{{ t('pages.thumbnail.titlePosition') }}</legend>
            <div class="thumb-segmented">
              <label v-for="option in positionOptions" :key="option.value" :class="{ selected: titlePosition === option.value }">
                <input v-model="titlePosition" class="sr-only" type="radio" name="thumb-title-position" :value="option.value">
                <span>{{ option.label }}</span>
              </label>
            </div>
          </fieldset>

          <fieldset class="thumb-field">
            <legend>{{ t('pages.thumbnail.titleColor') }}</legend>
            <div class="thumb-segmented">
              <label :class="{ selected: titleColor === 'white' }">
                <input v-model="titleColor" class="sr-only" type="radio" name="thumb-title-color" value="white">
                <span class="thumb-swatch thumb-swatch-white" aria-hidden="true" />
                <span>{{ t('pages.thumbnail.colorWhite') }}</span>
              </label>
              <label :class="{ selected: titleColor === 'black' }">
                <input v-model="titleColor" class="sr-only" type="radio" name="thumb-title-color" value="black">
                <span class="thumb-swatch thumb-swatch-black" aria-hidden="true" />
                <span>{{ t('pages.thumbnail.colorBlack') }}</span>
              </label>
            </div>
          </fieldset>

          <fieldset class="thumb-field">
            <legend>{{ t('pages.thumbnail.titleSize') }}</legend>
            <div class="thumb-segmented">
              <label v-for="option in sizeOptions" :key="option.value" :class="{ selected: titleSize === option.value }">
                <input v-model="titleSize" class="sr-only" type="radio" name="thumb-title-size" :value="option.value">
                <span>{{ option.label }}</span>
              </label>
            </div>
          </fieldset>
          <p class="thumb-hint">{{ t('pages.thumbnail.textPreviewNote') }}</p>
        </template>

        <hr class="thumb-divider">

        <h3>{{ t('pages.thumbnail.exportTitle') }}</h3>

        <fieldset class="thumb-field">
          <legend>{{ t('pages.thumbnail.formatTitle') }}</legend>
          <div class="thumb-segmented">
            <label :class="{ selected: exportFormat === 'png' }">
              <input v-model="exportFormat" class="sr-only" type="radio" name="thumb-format" value="png" aria-label="PNG">
              <span aria-hidden="true">PNG</span>
            </label>
            <label :class="{ selected: exportFormat === 'jpg' }">
              <input v-model="exportFormat" class="sr-only" type="radio" name="thumb-format" value="jpg" aria-label="JPG">
              <span aria-hidden="true">JPG</span>
            </label>
          </div>
        </fieldset>

        <div v-if="exportFormat === 'jpg'" class="thumb-field">
          <div class="thumb-slider-header">
            <label for="thumb-quality">{{ t('pages.thumbnail.quality') }}</label>
            <span class="thumb-slider-value">{{ t('pages.thumbnail.qualityValue', { value: quality }) }}</span>
          </div>
          <input
            id="thumb-quality"
            v-model.number="quality"
            class="thumb-slider"
            type="range"
            min="40"
            max="100"
            step="1"
            :style="{ '--slider-fill': qualityFill }"
            :aria-valuetext="t('pages.thumbnail.qualityValue', { value: quality })"
          >
          <p class="thumb-hint">{{ t('pages.thumbnail.qualityNote') }}</p>
        </div>

        <div class="thumb-field">
          <span class="thumb-field-label">{{ t('pages.thumbnail.output') }}</span>
          <dl class="thumb-output">
            <div>
              <dt>{{ t('pages.thumbnail.outputName') }}</dt>
              <dd class="thumb-output-name" translate="no" :title="plannedName">{{ plannedName }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.thumbnail.outputSize') }}</dt>
              <dd>{{ outputSize }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.thumbnail.outputFormat') }}</dt>
              <dd>{{ formatLabel }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.thumbnail.outputFileSize') }}</dt>
              <dd>{{ outputBytes }}</dd>
            </div>
          </dl>
        </div>

        <div class="thumb-actions">
          <p v-if="generation === 'idle'" class="thumb-status">
            <UIcon name="i-lucide-info" aria-hidden="true" />
            <span>
              <strong>{{ t('pages.thumbnail.notGenerated') }}</strong>
              <span class="thumb-status-detail">{{ t('pages.thumbnail.notGeneratedBody') }}</span>
            </span>
          </p>
          <p v-if="stale" class="thumb-status" role="status">{{ t('pages.thumbnail.staleNote') }}</p>
          <p v-else-if="generation === 'ready'" class="thumb-status" role="status">{{ t('pages.thumbnail.ready') }}</p>
          <p v-else-if="generation === 'cancelled'" class="thumb-status" role="status">{{ t('pages.thumbnail.cancelled') }}</p>
          <p v-if="running" class="thumb-status" role="status">{{ t('pages.thumbnail.generating') }}</p>
          <button type="button" class="thumb-button thumb-button-primary" :disabled="!canGenerate" :aria-busy="running" aria-describedby="thumb-generate-note" @click="generate">
            <UIcon name="i-lucide-image-plus" aria-hidden="true" />{{ t('pages.thumbnail.generate') }}
          </button>
          <p id="thumb-generate-note" class="thumb-hint">{{ t('pages.thumbnail.generateNote') }}</p>
          <button type="button" class="thumb-button thumb-button-secondary" :disabled="!canDownload" aria-describedby="thumb-download-note" @click="download">
            <UIcon name="i-lucide-download" aria-hidden="true" />{{ t('pages.thumbnail.download') }}
          </button>
          <p id="thumb-download-note" class="thumb-hint">{{ t('pages.thumbnail.downloadNote') }}</p>
          <button v-if="running || capturing" type="button" class="thumb-button thumb-button-quiet" @click="cancelGeneration">{{ t('common.cancel') }}</button>
          <button v-if="canDownload" type="button" class="thumb-button thumb-button-quiet" @click="previewOpen = true">{{ t('common.preview') }}</button>
          <span class="thumb-local"><UIcon name="i-lucide-shield-check" aria-hidden="true" />{{ t('common.processedLocally') }}</span>
        </div>
      </aside>
    </section>
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems" />
    <ToolsFacts id="video-thumbnail" />
    <ToolsGuide id="video-thumbnail" />
  </div>
</template>

<style scoped>
.thumb-tool { width: 100%; min-width: 0; max-width: 1080px; margin-inline: auto; }
.thumb-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.thumb-breadcrumb a { transition: color 180ms ease; }
.thumb-breadcrumb a:hover { color: var(--color-primary); }
.thumb-breadcrumb > .iconify { width: 13px; height: 13px; }
.thumb-heading { margin-bottom: 32px; }
.thumb-tool .thumb-heading h1 { margin: 0 0 14px; color: var(--color-on-surface); font-size: 50px; line-height: 1.08; font-weight: 700; letter-spacing: -.035em; overflow-wrap: anywhere; }
.thumb-tool .thumb-heading p { margin: 0; color: var(--color-secondary); font-size: 15px; line-height: 1.6; }
.thumb-entrance { width: 100%; max-width: 960px; margin-inline: auto; }
.thumb-entrance :deep(.file-picker-well) { padding-block: 32px; }
.thumb-tool .thumb-error { display: flex; align-items: flex-start; gap: 7px; margin: 14px 0 0; color: var(--color-error); font-size: 13px; line-height: 20px; }
.thumb-entrance .thumb-error { justify-content: center; text-align: center; }
.thumb-error > .iconify { flex-shrink: 0; width: 16px; height: 16px; margin-top: 2px; }

.thumb-workspace { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: 20px; min-width: 0; }
.thumb-main { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.thumb-card { min-width: 0; padding: 18px 20px 20px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 20px; background: white; box-shadow: 0 2px 8px rgb(15 23 42 / 3%); }
.thumb-card-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; min-width: 0; margin-bottom: 14px; }
.thumb-tool .thumb-card h2 { margin: 0; color: var(--color-on-surface); font-size: 14px; line-height: 20px; font-weight: 600; letter-spacing: -.01em; }
.thumb-chip { flex: 0 0 auto; padding: 2px 8px; border-radius: 99px; background: var(--color-surface-container-low); color: var(--color-on-surface-variant); font-size: 11px; line-height: 18px; font-weight: 500; font-variant-numeric: tabular-nums; }

.thumb-stage { position: relative; display: grid; place-items: center; min-width: 0; aspect-ratio: 16 / 9; max-height: 400px; overflow: hidden; border: 1px solid rgb(255 255 255 / 8%); border-radius: 16px; background: #15191f; }
.thumb-video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #0b0d11; }
.thumb-video:focus-visible { outline-offset: -4px; }
.thumb-stage-status { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 24px; color: #cbd5e1; font-size: 13px; line-height: 20px; text-align: center; }
.thumb-stage-failed { gap: 6px; }
.thumb-stage-icon { width: 26px; height: 26px; color: #64748b; }
.thumb-tool .thumb-stage-title { margin: 2px 0 0; color: #f1f5f9; font-size: 15px; line-height: 22px; font-weight: 600; }
.thumb-tool .thumb-stage-detail { margin: 0; max-width: 40ch; color: #94a3b8; font-size: 12px; line-height: 18px; }
.thumb-stage-failed .thumb-button { margin-top: 12px; }
.thumb-spinner { width: 18px; height: 18px; animation: thumb-spin 1s linear infinite; }

.thumb-scrub { display: flex; flex-direction: column; gap: 4px; margin-top: 16px; }
.thumb-scrub-times { display: flex; align-items: baseline; gap: 6px; color: var(--color-secondary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; }
.thumb-scrub-times > time:first-child { color: var(--color-on-surface); font-weight: 500; }
.thumb-scrub-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 14px; margin-top: 8px; }
.thumb-tool .thumb-selected { margin: 0; color: var(--color-on-surface); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; }
.thumb-tool .thumb-selected-empty { color: var(--color-secondary); }

.thumb-frame-stage { display: grid; place-items: center; min-width: 0; min-height: 200px; padding: 14px; border-radius: 16px; background: var(--color-surface-container-low); }
.thumb-tool .thumb-frame-empty { display: flex; flex-direction: column; align-items: center; gap: 8px; max-width: 34ch; margin: 0; padding: 24px 12px; color: var(--color-secondary); font-size: 13px; line-height: 20px; text-align: center; }
.thumb-frame-empty > .iconify { width: 22px; height: 22px; color: var(--color-outline); }
/* Width is bounded by the height budget so every ratio keeps its exact shape. */
.thumb-frame {
  position: relative;
  width: min(100%, calc(var(--thumb-frame-height) * var(--thumb-ratio)));
  aspect-ratio: var(--thumb-ratio);
  margin-inline: auto;
  overflow: hidden;
  border-radius: 10px;
  background: #15191f;
  container-type: inline-size;
}
.thumb-frame-canvas { display: block; width: 100%; height: 100%; touch-action: none; cursor: grab; }
.thumb-frame-canvas:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: -3px; }
.thumb-frame-canvas:active { cursor: grabbing; }
.thumb-tool .thumb-frame-status { position: absolute; inset: auto 0 0; margin: 0; padding: 6px 10px; background: rgb(15 23 42 / 62%); color: #e2e8f0; font-size: 11px; line-height: 16px; text-align: center; }
.thumb-title { position: absolute; left: 0; right: 0; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; padding: 6cqw; font-weight: 700; line-height: 1.22; letter-spacing: -.01em; text-align: center; overflow-wrap: anywhere; }
.thumb-title-top { top: 0; }
.thumb-title-center { top: 50%; transform: translateY(-50%); }
.thumb-title-bottom { bottom: 0; }
.thumb-title-white { color: #fff; text-shadow: 0 1px 4px rgb(0 0 0 / 55%); }
.thumb-title-black { color: #000; text-shadow: 0 1px 4px rgb(255 255 255 / 45%); }
.thumb-title-small { font-size: 5cqw; }
.thumb-title-medium { font-size: 6.5cqw; }
.thumb-title-large { font-size: 8.5cqw; }

.thumb-info { padding: 18px 20px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 18px; background: white; box-shadow: 0 2px 8px rgb(15 23 42 / 3%); }
.thumb-info-header { display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; min-width: 0; margin-bottom: 14px; }
.thumb-tool .thumb-info-header h2 { margin: 0; color: var(--color-on-surface); font-size: 14px; line-height: 20px; font-weight: 600; letter-spacing: -.01em; }
.thumb-info-header .thumb-button { flex: 0 0 auto; }
.thumb-info-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 12px 20px; margin: 0; }
.thumb-info-wide { grid-column: 1 / -1; }
.thumb-info-list dt { color: var(--color-secondary); font-size: 11px; line-height: 16px; }
.thumb-info-list dd { margin: 2px 0 0; min-width: 0; color: var(--color-on-surface); font-size: 13px; line-height: 18px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.thumb-info-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.thumb-replace-input { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

.thumb-panel { display: flex; flex-direction: column; gap: 13px; min-width: 0; padding: 20px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 20px; background: white; box-shadow: 0 2px 8px rgb(15 23 42 / 3%); }
.thumb-tool .thumb-panel h2 { margin: 0; color: var(--color-on-surface); font-size: 16px; line-height: 24px; font-weight: 600; letter-spacing: -.01em; }
.thumb-tool .thumb-panel h3 { margin: 0; color: var(--color-on-surface); font-size: 14px; line-height: 20px; font-weight: 600; letter-spacing: -.01em; }
.thumb-field { min-width: 0; margin: 0; padding: 0; border: 0; }
.thumb-field legend { padding: 0; margin-bottom: 6px; color: var(--color-on-surface); font-size: 13px; line-height: 20px; font-weight: 500; }
.thumb-field-label { display: block; margin-bottom: 6px; color: var(--color-on-surface); font-size: 13px; line-height: 20px; font-weight: 500; }
.thumb-tool .thumb-hint { margin: 6px 0 0; color: var(--color-secondary); font-size: 11px; line-height: 17px; }

.thumb-ratio-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.thumb-ratio-grid label { display: flex; align-items: center; gap: 7px; min-width: 0; min-height: 40px; padding: 6px 9px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 9px; background: #f4f5f9; color: var(--color-secondary); font-size: 12px; line-height: 18px; font-weight: 500; cursor: pointer; transition: color 180ms ease, background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease; }
.thumb-ratio-grid label.selected { border-color: color-mix(in srgb, var(--color-primary-container) 45%, transparent); background: white; color: var(--color-primary); box-shadow: 0 1px 3px rgb(15 23 42 / 8%); }
.thumb-ratio-grid label:has(input:focus-visible) { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.thumb-ratio-icon { flex: 0 0 auto; border: 1.5px solid currentColor; border-radius: 2px; opacity: .75; }

/* Source frame schematic mirrors the current crop position. */
.thumb-crop { display: grid; place-items: center; padding: 10px; border-radius: 12px; background: var(--color-surface-container-low); }
/* Capped so the schematic never becomes the tallest block in the panel. */
.thumb-crop-source { position: relative; width: 100%; max-width: 168px; border-radius: 6px; background: #e3e7f0; box-shadow: inset 0 0 0 1px rgb(15 23 42 / 8%); }
.thumb-crop-window { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); border: 1px dashed var(--color-primary-container); border-radius: 4px; background: rgb(255 255 255 / 26%); }
.thumb-crop-guide { position: absolute; background: color-mix(in srgb, var(--color-primary-container) 34%, transparent); }
.thumb-crop-guide-x { top: 50%; left: 0; right: 0; height: 1px; }
.thumb-crop-guide-y { left: 50%; top: 0; bottom: 0; width: 1px; }

.thumb-segmented { display: flex; gap: 3px; padding: 3px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 10px; background: #f4f5f9; }
.thumb-segmented label { position: relative; display: flex; align-items: center; justify-content: center; flex: 1; gap: 6px; min-width: 0; min-height: 34px; padding: 5px 6px; border-radius: 8px; color: var(--color-secondary); font-size: 12px; line-height: 18px; font-weight: 500; text-align: center; cursor: pointer; transition: color 180ms ease, background-color 180ms ease, box-shadow 180ms ease; }
.thumb-segmented label.selected { background: white; color: var(--color-primary); box-shadow: 0 1px 3px rgb(15 23 42 / 8%); }
.thumb-segmented label:has(input:focus-visible) { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.thumb-swatch { width: 12px; height: 12px; flex: 0 0 auto; border-radius: 3px; box-shadow: inset 0 0 0 1px rgb(15 23 42 / 16%); }
.thumb-swatch-white { background: #fff; }
.thumb-swatch-black { background: #000; }

.thumb-input { width: 100%; min-width: 0; min-height: 42px; padding: 9px 12px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 80%, transparent); border-radius: 10px; background: white; color: var(--color-on-surface); font: inherit; font-size: 14px; line-height: 22px; }
.thumb-input::placeholder { color: var(--color-secondary); }

.thumb-switch { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; cursor: pointer; }
.thumb-switch .thumb-field-label { margin-bottom: 0; }
.thumb-switch-track { position: relative; flex: 0 0 auto; width: 38px; height: 22px; border-radius: 99px; background: #d8dbe4; transition: background-color 180ms ease; }
.thumb-switch-track::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: white; box-shadow: 0 1px 3px rgb(15 23 42 / 20%); transition: transform 180ms ease; }
.thumb-switch input:checked + .thumb-switch-track { background: var(--color-primary-container); }
.thumb-switch input:checked + .thumb-switch-track::after { transform: translateX(16px); }
.thumb-switch:has(input:focus-visible) .thumb-switch-track { outline: 2px solid var(--color-primary-container); outline-offset: 3px; }

.thumb-slider-header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 2px; }
.thumb-slider-header label { color: var(--color-on-surface); font-size: 13px; line-height: 20px; font-weight: 500; }
.thumb-slider-value { color: var(--color-secondary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; }
.thumb-slider { display: block; width: 100%; height: 28px; margin: 0; appearance: none; -webkit-appearance: none; background: transparent; cursor: pointer; }
.thumb-slider::-webkit-slider-runnable-track { height: 5px; border-radius: 99px; background: linear-gradient(to right, var(--color-primary-container) var(--slider-fill), #e6e8ef var(--slider-fill)); }
.thumb-slider::-webkit-slider-thumb { width: 16px; height: 16px; margin-top: -5.5px; border: 1px solid #d4d7e1; border-radius: 50%; appearance: none; -webkit-appearance: none; background: white; box-shadow: 0 1px 4px rgb(15 23 42 / 14%); }
.thumb-slider::-moz-range-track { height: 5px; border-radius: 99px; background: #e6e8ef; }
.thumb-slider::-moz-range-progress { height: 5px; border-radius: 99px; background: var(--color-primary-container); }
.thumb-slider::-moz-range-thumb { width: 14px; height: 14px; border: 1px solid #d4d7e1; border-radius: 50%; background: white; box-shadow: 0 1px 4px rgb(15 23 42 / 14%); }
.thumb-slider:focus-visible { border-radius: 4px; outline-offset: 3px; }
.thumb-slider:disabled { opacity: .55; cursor: default; }

.thumb-divider { margin: 2px 0; border: 0; border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); }
.thumb-output { display: grid; gap: 6px; margin: 0; }
.thumb-output > div { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; align-items: baseline; }
.thumb-output dt { min-width: 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.thumb-output dd { margin: 0; min-width: 0; color: var(--color-on-surface); font-size: 12px; line-height: 18px; font-weight: 500; font-variant-numeric: tabular-nums; text-align: right; overflow-wrap: anywhere; }
.thumb-output-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.thumb-actions { display: flex; flex-direction: column; gap: 5px; margin-top: 2px; }
.thumb-actions .thumb-hint { margin: 0 0 6px; }
.thumb-tool .thumb-status { display: flex; align-items: flex-start; gap: 8px; margin: 0 0 8px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.thumb-status > .iconify { flex-shrink: 0; width: 15px; height: 15px; margin-top: 1px; }
.thumb-status strong { color: var(--color-on-surface); font-weight: 500; }
.thumb-status-detail { display: block; }
.thumb-local { display: inline-flex; align-items: center; justify-content: center; gap: 6px; margin-top: 6px; color: var(--color-secondary); font-size: 11px; line-height: 16px; }
.thumb-local > .iconify { width: 14px; height: 14px; }

.thumb-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; width: 100%; min-width: 0; min-height: 44px; padding: 9px 14px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--color-secondary); font: inherit; font-size: 13px; font-weight: 500; line-height: 20px; text-align: center; white-space: normal; overflow-wrap: anywhere; transition: background-color 180ms ease, color 180ms ease; }
.thumb-button > .iconify { flex-shrink: 0; width: 17px; height: 17px; }
.thumb-button:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.thumb-button-primary { min-height: 46px; color: white; background: var(--color-primary-container); box-shadow: 0 1px 2px rgb(79 70 229 / 10%); }
.thumb-button-primary:hover:not(:disabled) { background: var(--color-primary); }
.thumb-button-primary:disabled { color: color-mix(in srgb, var(--color-primary-container) 55%, white); background: color-mix(in srgb, var(--color-primary-container) 28%, white); box-shadow: none; }
.thumb-button-secondary { width: auto; color: var(--color-on-surface-variant); border-color: color-mix(in srgb, var(--color-outline-variant) 70%, transparent); background: white; }
.thumb-actions .thumb-button-secondary { width: 100%; }
.thumb-button-secondary:hover:not(:disabled) { background: var(--color-surface-container-low); }
.thumb-button-secondary:disabled { opacity: .6; }
.thumb-button-quiet { width: auto; min-height: 36px; padding: 6px 8px; font-size: 12px; }
.thumb-button-quiet:hover:not(:disabled) { color: var(--color-on-surface); background: var(--color-surface-container-low); }
.thumb-button:disabled { cursor: default; }

@media (min-width: 960px) {
  .thumb-tool { --thumb-frame-height: clamp(240px, calc(100svh - 560px), 380px); }
  .thumb-workspace { grid-template-columns: minmax(0, 65fr) minmax(300px, 35fr); gap: 24px; }
  .thumb-panel { padding: 22px; }
}
@media (max-width: 959px) {
  .thumb-tool { --thumb-frame-height: 320px; }
  .thumb-stage { max-height: 340px; }
}
@media (max-width: 639px) {
  .thumb-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .thumb-tool .thumb-heading h1 { font-size: 36px; line-height: 1.1; }
  .thumb-heading { margin-bottom: 28px; }
  .thumb-tool .thumb-heading p { font-size: 14px; }
  .thumb-entrance :deep(.file-picker-well) { padding-block: 24px; }
  .thumb-tool { --thumb-frame-height: 260px; }
  .thumb-card { padding: 16px; border-radius: 18px; }
  .thumb-stage { border-radius: 14px; max-height: 280px; }
  .thumb-frame-stage { min-height: 180px; padding: 10px; }
  .thumb-info { padding: 16px; border-radius: 16px; }
  .thumb-info-header { flex-wrap: wrap; }
  .thumb-panel { padding: 18px; }
  .thumb-button-quiet { min-height: 44px; }
  .thumb-slider { height: 34px; }
  .thumb-slider::-webkit-slider-thumb { width: 20px; height: 20px; margin-top: -7.5px; }
  .thumb-slider::-moz-range-thumb { width: 18px; height: 18px; }
}
@media (prefers-reduced-motion: reduce) {
  .thumb-breadcrumb a, .thumb-ratio-grid label, .thumb-segmented label, .thumb-switch-track, .thumb-switch-track::after, .thumb-button { transition: none; }
  .thumb-spinner { animation: none; }
}
@keyframes thumb-spin { to { transform: rotate(360deg); } }
</style>
