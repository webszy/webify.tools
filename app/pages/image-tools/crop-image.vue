<script setup lang="ts">
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import { cropFormats as formats, cropRatios as ratios, cropQuality } from '~/processing/image-crop/constraints'
import { imageCompressionError, openCompressionImage, validateCompressionImage } from '~/processing/image-compression/image'
import type { ImageCompressionMimeType } from '~/processing/image-compression/types'
import { assertCropSourceSize, renderCropImage } from '~/processing/image-crop/export'
import { cropFilename, cropHandles, initialCrop, isExactCrop, minimumCropEdge, outputCrop, resizeCrop, type CropHandle, type CropRect } from '~/processing/image-crop/geometry'

definePageMeta({ layout: 'default' })

const { t, localePath } = useI18n()
const route = useRoute()
const tool = useLocalizedTool('crop-image')
const category = useCategoryCopy('image-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
const { mode, isAgentMode } = useAgentMode()
if (!isAgentMode.value) useBreadcrumbStructuredData(() => [
  { name: category.value.name, path: localePath('/image-tools') },
  { name: tool.value.name, path: route.path },
])
const userMessage = useUserMessage()

type RatioId = typeof ratios[number]['id']
type ExportFormat = typeof formats[number]['id']

const DEFAULT_ZOOM = 100
const STAGE_MARGIN = 48

const file = shallowRef<File | null>(null)
const source = shallowRef<Awaited<ReturnType<typeof openCompressionImage>> | null>(null)
const sourceWidth = ref(0)
const sourceHeight = ref(0)
const crop = ref<CropRect>({ x: 0, y: 0, width: 0, height: 0 })
const ratio = ref<RatioId>('free')
const zoom = ref(DEFAULT_ZOOM)
const format = ref<ExportFormat>('jpg')
const quality = ref<number>(cropQuality.default)
const error = ref('')
const reading = ref(false)
const exporting = ref(false)
const exportChanged = ref(false)
const keyboardAnnouncement = ref('')
const stageBox = ref({ width: 0, height: 0 })
const stageEl = useTemplateRef<HTMLElement>('stage')
const imageHost = useTemplateRef<HTMLElement>('imageHost')
const canvasEl = useTemplateRef<HTMLElement>('canvas')
const replaceInput = useTemplateRef<HTMLInputElement>('replaceInput')
const bounds = computed(() => ({ width: sourceWidth.value, height: sourceHeight.value }))
const aspect = computed(() => ratios.find(item => item.id === ratio.value)!.aspect)
const outputMime = computed(() => formats.find(item => item.id === format.value)!.mimeType)
const outputSize = computed(() => sourceWidth.value ? outputCrop(crop.value, bounds.value) : { x: 0, y: 0, width: 0, height: 0 })
const frameStyle = computed(() => sourceWidth.value ? {
  left: `${crop.value.x / sourceWidth.value * 100}%`,
  top: `${crop.value.y / sourceHeight.value * 100}%`,
  width: `${crop.value.width / sourceWidth.value * 100}%`,
  height: `${crop.value.height / sourceHeight.value * 100}%`,
} : undefined)
const fitted = computed(() => {
  const availableWidth = Math.max(0, stageBox.value.width - STAGE_MARGIN)
  const availableHeight = Math.max(0, stageBox.value.height - STAGE_MARGIN)
  if (!sourceWidth.value || !availableWidth || !availableHeight) return { width: 0, height: 0 }
  const imageRatio = sourceWidth.value / sourceHeight.value
  let width = availableWidth
  let height = width / imageRatio
  if (height > availableHeight) {
    height = availableHeight
    width = height * imageRatio
  }
  return { width, height }
})
const displayWidth = computed(() => fitted.value.width * zoom.value / 100)
const displayHeight = computed(() => fitted.value.height * zoom.value / 100)
const showQuality = computed(() => format.value !== 'png')
const generation = ref(0)
const mounted = ref(false)
const inputType = ref<ImageCompressionMimeType>()
const failure = ref<AgentErrorCode>()
const executionId = ref(0)
const executionRevision = ref<number>()
const completed = shallowRef<{
  revision: number, execution: number, rect: CropRect, ratio: RatioId, mime: ImageCompressionMimeType,
  quality?: number, bytes: number
}>()
const minEdge = computed(() => minimumCropEdge(bounds.value))
// A draft may pass through invalid intermediate combinations while the four
// fields are being edited. Only commit an exact rectangle to the real editor.
const draft = shallowRef<Record<keyof CropRect, string>>()
const invalidRegion = computed(() => isAgentMode.value && !!inputType.value
  && (!!draft.value || !isExactCrop(outputSize.value, bounds.value, aspect.value)))
const agentError = computed(() => invalidRegion.value ? 'invalid_input' : failure.value)
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (reading.value) return 'reading'
  if (agentError.value) return 'error'
  if (!inputType.value) return 'idle'
  if (exporting.value) return 'processing'
  return completed.value ? 'completed' : 'ready'
})
const effective = computed(() => inputType.value && !invalidRegion.value ? outputSize.value : undefined)
const resultBinding = computed(() => {
  const task = completed.value
  if (!task || agentState.value !== 'completed') return {}
  return {
    'data-agent-input-revision': task.revision,
    'data-agent-execution-id': task.execution,
    'data-agent-applied-x': task.rect.x,
    'data-agent-applied-y': task.rect.y,
    'data-agent-applied-width': task.rect.width,
    'data-agent-applied-height': task.rect.height,
    'data-agent-applied-ratio': task.ratio,
    'data-agent-applied-format': task.mime,
    'data-agent-applied-quality': task.quality,
    'data-agent-output-bytes': task.bytes,
    'data-agent-outcome': 'cropped',
  }
})

function editCoordinate(key: keyof CropRect, event: Event) {
  if (!isAgentMode.value || !inputType.value || reading.value || exporting.value) return
  const { x, y, width, height } = outputSize.value
  const values = draft.value ?? { x: String(x), y: String(y), width: String(width), height: String(height) }
  const next = { ...values, [key]: (event.target as HTMLInputElement).value }
  const rect = { x: Number(next.x), y: Number(next.y), width: Number(next.width), height: Number(next.height) }
  if (Object.values(next).some(value => !/^\d+$/.test(value)) || !isExactCrop(rect, bounds.value, aspect.value)) {
    draft.value = next
    completed.value = undefined
    return
  }
  crop.value = rect
}

let exportGeneration = 0
let loadController: AbortController | undefined
let stageObserver: ResizeObserver | undefined
let activeImage: HTMLImageElement | null = null
let downloadUrl = ''
let downloadTimer: ReturnType<typeof setTimeout> | undefined
let dragFrame = 0
let drag: {
  pointerId: number
  handle: CropHandle
  startX: number
  startY: number
  lastX: number
  lastY: number
  origin: CropRect
  scaleX: number
  scaleY: number
} | null = null

watch([crop, ratio], () => { draft.value = undefined }, { flush: 'sync' })
watch([source, () => JSON.stringify(outputSize.value), format, () => showQuality.value ? quality.value : null,
  () => isAgentMode.value ? ratio.value : undefined, generation], () => {
  completed.value = undefined
  if (!exporting.value) return
  exportGeneration++
  exporting.value = false
  exportChanged.value = true
}, { flush: 'sync' })
watch(source, () => { exportChanged.value = false })
watch(ratio, () => {
  if (!sourceWidth.value || aspect.value === null) return
  crop.value = initialCrop(bounds.value, aspect.value)
}, { flush: 'sync' })

watch(zoom, async (next, previous) => {
  const stage = stageEl.value
  if (!stage || !previous || next === previous) return
  const centerX = stage.scrollLeft + stage.clientWidth / 2
  const centerY = stage.scrollTop + stage.clientHeight / 2
  const scale = next / previous
  await nextTick()
  if (next === DEFAULT_ZOOM) {
    stage.scrollLeft = 0
    stage.scrollTop = 0
    return
  }
  stage.scrollLeft = centerX * scale - stage.clientWidth / 2
  stage.scrollTop = centerY * scale - stage.clientHeight / 2
})

function measureStage() {
  const stage = stageEl.value
  if (!stage) return
  const width = stage.clientWidth
  const height = stage.clientHeight
  if (width === stageBox.value.width && height === stageBox.value.height) return
  stopDrag()
  stageBox.value = { width, height }
}

watch(stageEl, (stage, _previous, onCleanup) => {
  stageObserver?.disconnect()
  if (!stage || typeof ResizeObserver === 'undefined') return
  stageObserver = new ResizeObserver(() => measureStage())
  stageObserver.observe(stage)
  measureStage()
  onCleanup(() => stageObserver?.disconnect())
})

function mountImage(image: HTMLImageElement) {
  image.alt = file.value ? t('pages.crop.previewOf', { name: file.value.name }) : ''
  image.draggable = false
  image.className = 'crop-source-image'
  activeImage = image
  imageHost.value?.replaceChildren(image)
}

onUpdated(() => {
  if (activeImage && imageHost.value && activeImage.parentElement !== imageHost.value) imageHost.value.replaceChildren(activeImage)
})

function releaseDownload() {
  clearTimeout(downloadTimer)
  if (downloadUrl) URL.revokeObjectURL(downloadUrl)
  downloadUrl = ''
}

function releaseSource() {
  source.value?.dispose()
  source.value = null
  activeImage = null
}

function stopDrag() {
  if (dragFrame) cancelAnimationFrame(dragFrame)
  dragFrame = 0
  drag = null
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
}

function onSelect(files: File[]) {
  const selected = files[0]
  if (selected) void readSelection(selected)
}

async function readSelection(selected: File) {
  const token = ++generation.value
  inputType.value = undefined
  failure.value = undefined
  draft.value = undefined
  loadController?.abort()
  const controller = new AbortController()
  loadController = controller
  reading.value = true
  error.value = ''
  let pendingSource: Awaited<ReturnType<typeof openCompressionImage>> | null = null
  try {
    const mime = await validateCompressionImage(selected, controller.signal)
    const opened = await openCompressionImage(selected, controller.signal)
    pendingSource = opened
    if (token !== generation.value || controller.signal.aborted) return
    assertCropSourceSize(opened.width, opened.height)
    stopDrag()
    releaseDownload()
    releaseSource()
    source.value = opened
    pendingSource = null
    file.value = selected
    sourceWidth.value = opened.width
    sourceHeight.value = opened.height
    ratio.value = 'free'
    zoom.value = DEFAULT_ZOOM
    format.value = 'jpg'
    quality.value = cropQuality.default
    keyboardAnnouncement.value = ''
    crop.value = initialCrop({ width: opened.width, height: opened.height }, null)
    await nextTick()
    if (token !== generation.value || source.value !== opened) return
    inputType.value = mime
    measureStage()
    mountImage(opened.image)
  }
  catch (cause) {
    if (token !== generation.value || controller.signal.aborted) return
    const issue = imageCompressionError(cause, 'Unable to read this image.')
    failure.value = issue.code === 'unsupported-format' ? 'unsupported_format'
      : issue.code === 'invalid-input' ? 'invalid_input' : 'input_read_failed'
    error.value = issue.message
  }
  finally {
    pendingSource?.dispose()
    if (token === generation.value) reading.value = false
  }
}

function invalidSelection(selection: { code: 'type' | 'size' | 'count', message: string }) {
  generation.value++
  loadController?.abort()
  reading.value = false
  inputType.value = undefined
  failure.value = selection.code === 'type' ? 'unsupported_format' : 'invalid_input'
  error.value = selection.code === 'count'
    ? 'Choose one image at a time.'
    : selection.code === 'size'
      ? selection.message
      : 'Unsupported image format. Choose a JPEG, PNG, or WebP.'
}

function changeImage() {
  replaceInput.value?.click()
}

function onReplace(event: Event) {
  const input = event.target as HTMLInputElement
  const selected = input.files?.[0]
  input.value = ''
  if (selected) void readSelection(selected)
}

function resetCrop() {
  zoom.value = DEFAULT_ZOOM
  if (sourceWidth.value) crop.value = initialCrop(bounds.value, aspect.value)
  void nextTick(() => {
    if (!stageEl.value) return
    stageEl.value.scrollLeft = 0
    stageEl.value.scrollTop = 0
  })
}

function resetSettings() {
  ratio.value = 'free'
  format.value = 'jpg'
  quality.value = cropQuality.default
  resetCrop()
}

function onCropKeydown(event: KeyboardEvent, handle: CropHandle) {
  if (!sourceWidth.value || reading.value || exporting.value || event.altKey || event.ctrlKey || event.metaKey) return
  const step = event.shiftKey ? 10 : 1
  let dx = 0
  let dy = 0
  switch (event.key) {
    case 'ArrowLeft': dx = -step; break
    case 'ArrowRight': dx = step; break
    case 'ArrowUp': dy = -step; break
    case 'ArrowDown': dy = step; break
    default: return
  }
  event.preventDefault()
  stopDrag()
  crop.value = resizeCrop(crop.value, handle, dx, dy, bounds.value, aspect.value)
  keyboardAnnouncement.value = t('pages.crop.selection', { ...outputSize.value })
}

function onPointerDown(event: PointerEvent, handle: CropHandle) {
  if (!canvasEl.value || !sourceWidth.value || reading.value || exporting.value) return
  if (event.pointerType === 'mouse' && event.button !== 0) return
  event.preventDefault()
  const box = canvasEl.value.getBoundingClientRect()
  if (!box.width || !box.height) return
  const handleElement = event.currentTarget
  if (handleElement instanceof HTMLElement) {
    try { handleElement.setPointerCapture(event.pointerId) }
    catch { /* A pointer can end before capture; window listeners still finish the drag. */ }
  }
  drag = {
    pointerId: event.pointerId,
    handle,
    startX: event.clientX,
    startY: event.clientY,
    lastX: event.clientX,
    lastY: event.clientY,
    origin: { ...crop.value },
    scaleX: sourceWidth.value / box.width,
    scaleY: sourceHeight.value / box.height,
  }
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
}

function onPointerMove(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.pointerId) return
  event.preventDefault()
  const point = {
    dx: (event.clientX - drag.startX) * drag.scaleX,
    dy: (event.clientY - drag.startY) * drag.scaleY,
    screenX: event.clientX,
    screenY: event.clientY,
  }
  if (dragFrame) {
    pendingMove = point
    return
  }
  pendingMove = point
  dragFrame = requestAnimationFrame(applyDrag)
}

let pendingMove = { dx: 0, dy: 0, screenX: 0, screenY: 0 }

function applyDrag() {
  dragFrame = 0
  if (!drag) return
  const before = crop.value
  const next = resizeCrop(drag.origin, drag.handle, pendingMove.dx, pendingMove.dy, bounds.value, aspect.value)
  crop.value = next
  const stage = stageEl.value
  if (drag.handle === 'move' && stage) {
    const usedX = (next.x - before.x) / drag.scaleX
    const usedY = (next.y - before.y) / drag.scaleY
    stage.scrollLeft -= pendingMove.screenX - drag.lastX - usedX
    stage.scrollTop -= pendingMove.screenY - drag.lastY - usedY
    drag.lastX = pendingMove.screenX
    drag.lastY = pendingMove.screenY
  }
}

function onPointerUp(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.pointerId) return
  if (dragFrame) {
    cancelAnimationFrame(dragFrame)
    dragFrame = 0
    applyDrag()
  }
  crop.value = outputCrop(crop.value, bounds.value)
  stopDrag()
}

async function downloadCrop() {
  const opened = source.value
  const current = file.value
  if (!opened || !current || reading.value || exporting.value) return
  if (isAgentMode.value && (agentState.value !== 'ready' || !isExactCrop(outputSize.value, bounds.value, aspect.value))) return
  const rect = outputSize.value
  crop.value = rect
  const revision = generation.value
  const execution = ++executionId.value
  executionRevision.value = revision
  const mime = outputMime.value
  const appliedRatio = ratio.value
  const appliedQuality = showQuality.value ? quality.value : undefined
  completed.value = undefined
  failure.value = undefined
  const token = ++exportGeneration
  exporting.value = true
  exportChanged.value = false
  error.value = ''
  let generated = false
  try {
    const result = await renderCropImage(opened.image, rect, bounds.value, mime, quality.value)
    if (token !== exportGeneration || generation.value !== revision || source.value !== opened) return
    generated = true
    releaseDownload()
    downloadUrl = URL.createObjectURL(result.blob)
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = cropFilename(current.name, result.mimeType)
    document.body.append(link)
    try { link.click() }
    finally { link.remove() }
    downloadTimer = setTimeout(releaseDownload, 60_000)
    completed.value = { revision, execution, rect, ratio: appliedRatio, mime: result.mimeType, quality: appliedQuality, bytes: result.blob.size }
  }
  catch (cause) {
    if (token !== exportGeneration) return
    releaseDownload()
    const issue = imageCompressionError(cause, 'Unable to crop this image.')
    failure.value = generated ? 'download_start_failed' : issue.code === 'unsupported-format' ? 'unsupported_format' : 'processing_failed'
    error.value = issue.message
  }
  finally {
    if (token === exportGeneration) exporting.value = false
  }
}

function dispose() {
  mounted.value = false
  generation.value++
  inputType.value = undefined
  exportGeneration += 1
  loadController?.abort()
  stopDrag()
  releaseDownload()
  releaseSource()
}
useAgentDocument(dispose)
onMounted(() => { mounted.value = true })
onBeforeUnmount(dispose)
</script>

<template>
  <div
    class="crop-tool"
    data-agent-tool="crop-image"
    :data-agent-version="agentContractVersion"
    :data-agent-mode="mode"
    :data-agent-state="agentState"
    :data-agent-error="agentError"
    :data-agent-input-revision="generation"
    :data-agent-input-type="inputType"
    :data-agent-input-width="inputType ? sourceWidth : undefined"
    :data-agent-input-height="inputType ? sourceHeight : undefined"
    :data-agent-execution-id="executionId"
    :data-agent-execution-revision="executionRevision"
    :data-agent-effective-x="effective?.x"
    :data-agent-effective-y="effective?.y"
    :data-agent-effective-width="effective?.width"
    :data-agent-effective-height="effective?.height"
    :data-agent-effective-ratio="inputType ? ratio : undefined"
    :data-agent-effective-format="inputType ? outputMime : undefined"
    :data-agent-effective-quality="inputType && showQuality ? quality : undefined"
    :data-agent-preview-zoom="inputType ? zoom : undefined"
    v-bind="resultBinding"
  >
    <nav v-if="!isAgentMode" :aria-label="t('common.breadcrumb')" class="crop-breadcrumb">
      <NuxtLink :to="localePath('/image-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>
    <header class="crop-heading">
      <ToolsPageTitle><h1>{{ tool.name }}</h1></ToolsPageTitle>
      <AgentModeBar v-if="isAgentMode" />
      <p v-else>{{ t('pages.crop.lead') }}</p>
    </header>

    <div v-if="!file" class="crop-entry">
      <FilePicker
        :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        :primary-text="t('pages.crop.drop')"
        :secondary-text="t('pages.crop.browse')"
        :detail-text="t('pages.crop.formats')"
        :trust-text="t('pages.crop.private')"
        :multiple="false"
        :local-only="true"
        :paste="true"
        @select="onSelect"
        @invalid="invalidSelection"
      />
      <p v-if="reading" class="crop-reading" role="status">{{ t('common.readingImage') }}</p>
      <p v-if="error" class="crop-error" role="alert">
        <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error) }}
      </p>
    </div>

    <section v-else class="crop-workspace" :aria-label="t('pages.crop.workspace')">
      <div class="crop-stage-column">
        <div ref="stage" class="crop-stage">
          <div class="crop-scroll" :style="{ width: `max(100%, ${displayWidth + STAGE_MARGIN}px)`, height: `max(100%, ${displayHeight + STAGE_MARGIN}px)` }">
            <div ref="canvas" data-agent-id="preview" class="crop-canvas" :style="{ width: `${displayWidth}px`, height: `${displayHeight}px` }">
              <div ref="imageHost" class="crop-image-host" />
              <div
                v-if="displayWidth"
                data-agent-id="crop-region"
                class="crop-window"
                :style="frameStyle"
                role="group"
                tabindex="0"
                :aria-label="t('pages.crop.region', { width: outputSize.width, height: outputSize.height })"
                aria-describedby="crop-keyboard-help"
                :aria-disabled="reading || exporting"
                @pointerdown="onPointerDown($event, 'move')"
                @keydown.self="onCropKeydown($event, 'move')"
              >
                <span class="crop-grid" />
                <button
                  v-for="handle in cropHandles"
                  :key="handle"
                  type="button"
                  :data-agent-handle="handle"
                  class="crop-handle"
                  :class="`crop-handle-${handle}`"
                  :aria-label="t('pages.crop.resizeHandle', { edge: t(`pages.crop.edges.${handle}`) })"
                  aria-describedby="crop-keyboard-help"
                  :disabled="reading || exporting"
                  @pointerdown.stop="onPointerDown($event, handle)"
                  @keydown.stop="onCropKeydown($event, handle)"
                />
              </div>
            </div>
          </div>
        </div>
        <div class="crop-source">
          <p class="crop-filename" :title="file.name">{{ file.name }}</p>
          <p v-if="sourceWidth" class="crop-source-meta">{{ t('pages.crop.imageSize', { width: sourceWidth, height: sourceHeight }) }}</p>
          <p id="crop-keyboard-help" class="crop-keyboard-help">{{ t('pages.crop.keyboardHelp') }}</p>
          <p class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ keyboardAnnouncement }}</p>
          <p v-if="reading" class="crop-reading" role="status">{{ t('common.readingImage') }}</p>
        </div>
      </div>

      <aside class="crop-panel" :aria-label="t('pages.crop.settings')">
        <fieldset class="crop-section">
          <legend>{{ t('pages.crop.aspectRatio') }}</legend>
          <div class="crop-ratios">
            <label v-for="item in ratios" :key="item.id" :data-agent-id="`ratio-${item.id}`" class="crop-ratio" :class="{ selected: ratio === item.id }">
              <input v-model="ratio" :data-agent-id="`ratio-option-${item.id}`" class="sr-only" type="radio" name="crop-ratio" :value="item.id">
              <span class="crop-mark" :class="`crop-mark-${item.mark}`" aria-hidden="true" />
              <span>{{ t(item.label) }}</span>
            </label>
          </div>
        </fieldset>

        <section class="crop-section" aria-labelledby="crop-settings-heading">
          <h2 id="crop-settings-heading">{{ t('pages.crop.cropSettings') }}</h2>
          <div class="crop-slider-field">
            <div class="crop-slider-head">
              <label id="crop-zoom-label" for="crop-zoom">{{ t('pages.crop.zoom') }}</label>
              <span>{{ t('pages.crop.zoomValue', { value: zoom }) }}</span>
            </div>
            <input
              id="crop-zoom"
              v-model.number="zoom"
              data-agent-id="zoom"
              class="crop-slider"
              type="range"
              min="100"
              max="400"
              step="1"
              :aria-valuetext="t('pages.crop.zoomValue', { value: zoom })"
              :style="{ '--crop-fill': `${(zoom - 100) / 3}%` }"
            >
          </div>
          <div v-if="isAgentMode" class="crop-coordinates">
            <label>
              {{ t('pages.redactor.x') }}
              <input
                data-agent-id="crop-x" type="number" required min="0" :max="sourceWidth - minEdge" step="1"
                :value="draft?.x ?? outputSize.x" :aria-invalid="invalidRegion" :disabled="reading || exporting"
                @input="editCoordinate('x', $event)"
              >
            </label>
            <label>
              {{ t('pages.redactor.y') }}
              <input
                data-agent-id="crop-y" type="number" required min="0" :max="sourceHeight - minEdge" step="1"
                :value="draft?.y ?? outputSize.y" :aria-invalid="invalidRegion" :disabled="reading || exporting"
                @input="editCoordinate('y', $event)"
              >
            </label>
            <label>
              {{ t('pages.redactor.width') }}
              <input
                data-agent-id="crop-width" type="number" required :min="minEdge" :max="sourceWidth" step="1"
                :value="draft?.width ?? outputSize.width" :aria-invalid="invalidRegion" :disabled="reading || exporting"
                @input="editCoordinate('width', $event)"
              >
            </label>
            <label>
              {{ t('pages.redactor.height') }}
              <input
                data-agent-id="crop-height" type="number" required :min="minEdge" :max="sourceHeight" step="1"
                :value="draft?.height ?? outputSize.height" :aria-invalid="invalidRegion" :disabled="reading || exporting"
                @input="editCoordinate('height', $event)"
              >
            </label>
          </div>
          <p v-if="invalidRegion" class="crop-error" role="alert">{{ t('errors.invalidCrop') }}</p>
          <div class="crop-size" :data-agent-id="agentState === 'completed' ? 'result' : undefined" v-bind="resultBinding">
            <p class="crop-size-label">{{ t('pages.crop.cropSize') }}</p>
            <p class="crop-size-value">{{ t('pages.crop.sizeReadout', { width: outputSize.width, height: outputSize.height }) }}</p>
            <p class="crop-note">{{ t('pages.crop.sizeNote') }}</p>
          </div>
          <button type="button" class="crop-button crop-button-quiet" data-agent-id="reset-crop" @click="resetCrop">
            <UIcon name="i-lucide-rotate-ccw" aria-hidden="true" />{{ t('pages.crop.resetCrop') }}
          </button>
        </section>

        <section class="crop-section" aria-labelledby="crop-export-heading">
          <h2 id="crop-export-heading">{{ t('pages.crop.exportSettings') }}</h2>
          <fieldset class="crop-format" :disabled="exporting">
            <legend>{{ t('pages.crop.format') }}</legend>
            <div class="crop-segments">
              <label v-for="item in formats" :key="item.id" :data-agent-id="`format-${item.id}`" class="crop-segment" :class="{ selected: format === item.id }">
                <input v-model="format" :data-agent-id="`format-option-${item.id}`" class="sr-only" type="radio" name="crop-format" :value="item.id">
                <span>{{ t(item.label) }}</span>
              </label>
            </div>
          </fieldset>
          <div v-if="showQuality" class="crop-slider-field">
            <div class="crop-slider-head">
              <label id="crop-quality-label" for="crop-quality">{{ t('pages.crop.quality') }}</label>
              <span>{{ t('pages.crop.qualityValue', { value: quality }) }}</span>
            </div>
            <input
              id="crop-quality"
              v-model.number="quality"
              data-agent-id="quality"
              class="crop-slider"
              type="range"
              :min="cropQuality.min"
              :max="cropQuality.max"
              :step="cropQuality.step"
              :disabled="exporting"
              :aria-valuetext="t('pages.crop.qualityValue', { value: quality })"
              :style="{ '--crop-fill': `${quality}%` }"
            >
          </div>
          <button
            :data-agent-id="agentState === 'ready' || agentState === 'completed' ? 'download' : undefined"
            v-bind="resultBinding"
            type="button" class="crop-button crop-button-primary"
            :disabled="exporting || reading || (isAgentMode && agentState !== 'ready')" :aria-busy="exporting"
            @click="downloadCrop"
          >
            <UIcon name="i-lucide-crop" aria-hidden="true" />{{ exporting ? t('pages.crop.cropping') : t('pages.crop.action') }}
          </button>
          <p v-if="exportChanged" class="crop-note" role="status">{{ t('common.exportAgain') }}</p>
          <p v-if="error" class="crop-error" role="alert">
            <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error) }}
          </p>
          <div class="crop-secondary">
            <button type="button" class="crop-button crop-button-quiet" :disabled="exporting" data-agent-id="replace" @click="changeImage">
              <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('pages.crop.changeImage') }}
            </button>
            <button type="button" class="crop-button crop-button-quiet" :disabled="exporting" data-agent-id="reset-settings" @click="resetSettings">
              <UIcon name="i-lucide-rotate-ccw" aria-hidden="true" />{{ t('pages.crop.reset') }}
            </button>
          </div>
          <input
            ref="replaceInput" data-agent-id="replace-input"
            class="crop-replace-input"
            type="file"
            tabindex="-1"
            aria-hidden="true"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            @change="onReplace"
          >
        </section>
      </aside>
    </section>
    <ToolsFacts v-if="!isAgentMode" id="crop-image" />
    <ToolsGuide v-if="!isAgentMode" id="crop-image" />
  </div>
</template>

<style scoped>
.crop-tool { width: 100%; min-width: 0; }
.crop-coordinates { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.crop-coordinates label { display: grid; gap: 4px; min-width: 0; color: var(--color-secondary); font-size: 13px; overflow-wrap: anywhere; }
.crop-coordinates input { width: 100%; min-width: 0; height: 40px; padding: 0 8px; border: 1px solid var(--color-outline-variant); border-radius: 8px; color: var(--color-on-surface); }
.crop-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.crop-breadcrumb a { transition: color 180ms ease; }
.crop-breadcrumb a:hover { color: var(--color-primary); }
.crop-breadcrumb > .iconify { width: 13px; height: 13px; }
.crop-heading { margin-bottom: 28px; }
.crop-tool .crop-heading h1 { margin: 0 0 12px; color: var(--color-on-surface); font-size: 42px; line-height: 1.12; font-weight: 700; letter-spacing: -.035em; overflow-wrap: anywhere; }
.crop-tool .crop-heading p { margin: 0; color: var(--color-secondary); font-size: 15px; line-height: 1.6; }
.crop-entry { width: 100%; max-width: 960px; margin-inline: auto; }
.crop-tool .crop-reading { margin: 12px 0 0; color: var(--color-secondary); font-size: 13px; line-height: 20px; text-align: center; }
.crop-tool .crop-error { display: flex; align-items: flex-start; justify-content: center; gap: 7px; margin: 14px 0 0; color: var(--color-error); font-size: 13px; line-height: 20px; text-align: center; }
.crop-error .iconify { flex-shrink: 0; width: 16px; height: 16px; margin-top: 2px; }

.crop-workspace { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: 20px; min-width: 0; }
.crop-stage-column, .crop-panel, .crop-source { min-width: 0; }
.crop-stage {
  height: clamp(220px, 56vw, 380px);
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent);
  border-radius: 18px;
  background: #f7f8fa;
  touch-action: pan-x pan-y;
}
.crop-scroll { display: flex; align-items: center; justify-content: center; box-sizing: border-box; padding: 24px; }
.crop-canvas { position: relative; flex: none; touch-action: pan-x pan-y; user-select: none; }
.crop-image-host { position: absolute; inset: 0; }
.crop-image-host :deep(img) { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: fill; user-select: none; -webkit-user-drag: none; }
.crop-window { position: absolute; border: 1.5px solid rgb(255 255 255 / 94%); box-shadow: 0 0 0 999px rgb(15 23 42 / 38%); cursor: move; touch-action: none; }
.crop-window:focus-visible { outline: 3px solid var(--color-primary-container); outline-offset: 3px; }
.crop-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(to right, transparent calc(33.333% - 0.5px), rgb(255 255 255 / 70%) calc(33.333% - 0.5px), rgb(255 255 255 / 70%) calc(33.333% + 0.5px), transparent calc(33.333% + 0.5px), transparent calc(66.666% - 0.5px), rgb(255 255 255 / 70%) calc(66.666% - 0.5px), rgb(255 255 255 / 70%) calc(66.666% + 0.5px), transparent calc(66.666% + 0.5px)),
    linear-gradient(to bottom, transparent calc(33.333% - 0.5px), rgb(255 255 255 / 70%) calc(33.333% - 0.5px), rgb(255 255 255 / 70%) calc(33.333% + 0.5px), transparent calc(33.333% + 0.5px), transparent calc(66.666% - 0.5px), rgb(255 255 255 / 70%) calc(66.666% - 0.5px), rgb(255 255 255 / 70%) calc(66.666% + 0.5px), transparent calc(66.666% + 0.5px)),
    linear-gradient(to right, transparent calc(33.333% + 0.5px), rgb(15 23 42 / 35%) calc(33.333% + 0.5px), rgb(15 23 42 / 35%) calc(33.333% + 1.5px), transparent calc(33.333% + 1.5px), transparent calc(66.666% + 0.5px), rgb(15 23 42 / 35%) calc(66.666% + 0.5px), rgb(15 23 42 / 35%) calc(66.666% + 1.5px), transparent calc(66.666% + 1.5px)),
    linear-gradient(to bottom, transparent calc(33.333% + 0.5px), rgb(15 23 42 / 35%) calc(33.333% + 0.5px), rgb(15 23 42 / 35%) calc(33.333% + 1.5px), transparent calc(33.333% + 1.5px), transparent calc(66.666% + 0.5px), rgb(15 23 42 / 35%) calc(66.666% + 0.5px), rgb(15 23 42 / 35%) calc(66.666% + 1.5px), transparent calc(66.666% + 1.5px));
}
.crop-handle { position: absolute; z-index: 1; display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; background: transparent; touch-action: none; }
.crop-handle::after { content: ''; width: 10px; height: 10px; border: 1.5px solid rgb(15 23 42 / 28%); border-radius: 2px; background: white; box-shadow: 0 1px 2px rgb(15 23 42 / 16%); }
.crop-handle:focus-visible::after { outline: 3px solid var(--color-primary-container); outline-offset: 3px; }
.crop-handle-n::after, .crop-handle-s::after { width: 18px; height: 6px; border-radius: 99px; }
.crop-handle-e::after, .crop-handle-w::after { width: 6px; height: 18px; border-radius: 99px; }
.crop-handle-nw { top: 0; left: 0; transform: translate(-50%, -50%); cursor: nwse-resize; }
.crop-handle-n { top: 0; left: 50%; transform: translate(-50%, -50%); cursor: ns-resize; }
.crop-handle-ne { top: 0; right: 0; transform: translate(50%, -50%); cursor: nesw-resize; }
.crop-handle-e { top: 50%; right: 0; transform: translate(50%, -50%); cursor: ew-resize; }
.crop-handle-se { right: 0; bottom: 0; transform: translate(50%, 50%); cursor: nwse-resize; }
.crop-handle-s { bottom: 0; left: 50%; transform: translate(-50%, 50%); cursor: ns-resize; }
.crop-handle-sw { bottom: 0; left: 0; transform: translate(-50%, 50%); cursor: nesw-resize; }
.crop-handle-w { top: 50%; left: 0; transform: translate(-50%, -50%); cursor: ew-resize; }
.crop-source { padding-top: 12px; }
.crop-filename { margin: 0; overflow: hidden; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.crop-tool .crop-source-meta,
.crop-tool .crop-source .crop-reading { margin: 2px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; text-align: start; }
.crop-source-meta { font-variant-numeric: tabular-nums; }
.crop-tool .crop-keyboard-help { margin: 6px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }

.crop-panel { position: relative; padding: 16px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 18px; background: white; box-shadow: 0 1px 5px rgb(15 23 42 / 3%); }
.crop-panel .crop-error { justify-content: flex-start; text-align: start; }
.crop-section { min-width: 0; min-inline-size: 0; margin: 0; padding: 0; border: 0; }
.crop-section + .crop-section { margin-top: 16px; padding-top: 16px; border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); }
.crop-section legend,
.crop-tool .crop-section h2 { margin: 0 0 10px; padding: 0; color: var(--color-secondary); font-size: 12px; font-weight: 600; line-height: 18px; }
.crop-ratios { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
.crop-ratio { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-width: 0; min-height: 64px; padding: 8px 2px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 65%, transparent); border-radius: 10px; background: white; color: var(--color-secondary); font-size: 11px; font-weight: 600; line-height: 14px; text-align: center; cursor: pointer; }
.crop-ratio.selected { border-color: var(--color-primary-container); background: color-mix(in srgb, var(--color-primary-fixed) 62%, white); color: var(--color-primary); }
.crop-ratio:has(input:focus-visible) { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.crop-mark { display: block; flex-shrink: 0; border: 1.5px solid currentColor; border-radius: 2px; }
.crop-mark-free { width: 16px; height: 12px; border-style: dashed; }
.crop-mark-square { width: 14px; height: 14px; }
.crop-mark-landscape { width: 18px; height: 14px; }
.crop-mark-wide { width: 20px; height: 11px; }
.crop-mark-portrait { width: 11px; height: 18px; }

.crop-slider-field { margin-top: 14px; }
.crop-slider-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 4px; }
.crop-slider-head label { color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; }
.crop-slider-head span { color: var(--color-secondary); font-size: 13px; line-height: 20px; font-variant-numeric: tabular-nums; }
.crop-slider { display: block; width: 100%; height: 28px; margin: 0; appearance: none; -webkit-appearance: none; background: transparent; cursor: pointer; }
.crop-slider::-webkit-slider-runnable-track { height: 5px; border-radius: 99px; background: linear-gradient(to right, var(--color-primary-container) var(--crop-fill), #e6e8ef var(--crop-fill)); }
.crop-slider::-webkit-slider-thumb { width: 16px; height: 16px; margin-top: -5.5px; border: 1px solid #d4d7e1; border-radius: 50%; appearance: none; -webkit-appearance: none; background: white; box-shadow: 0 1px 4px rgb(15 23 42 / 14%); }
.crop-slider::-moz-range-track { height: 5px; border-radius: 99px; background: #e6e8ef; }
.crop-slider::-moz-range-progress { height: 5px; border-radius: 99px; background: var(--color-primary-container); }
.crop-slider::-moz-range-thumb { width: 14px; height: 14px; border: 1px solid #d4d7e1; border-radius: 50%; background: white; box-shadow: 0 1px 4px rgb(15 23 42 / 14%); }
.crop-slider:focus-visible { border-radius: 4px; outline-offset: 3px; }
.crop-slider:disabled { cursor: default; }
.crop-size { margin-top: 14px; }
.crop-tool .crop-size-label,
.crop-tool .crop-note { margin: 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.crop-tool .crop-size-value { margin: 4px 0 0; color: var(--color-on-surface); font-size: 14px; font-weight: 500; line-height: 20px; font-variant-numeric: tabular-nums; }
.crop-tool .crop-note { margin-top: 4px; }
.crop-section > .crop-button { margin-top: 12px; }

.crop-format { min-width: 0; min-inline-size: 0; margin: 0; padding: 0; border: 0; }
.crop-format:disabled { opacity: .6; }
.crop-format legend { margin: 0 0 8px; padding: 0; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; }
.crop-segments { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 3px; padding: 3px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 10px; background: #f7f8fa; }
.crop-segment { min-width: 0; }
.crop-segment span { display: grid; place-items: center; min-height: 36px; padding: 6px 8px; border-radius: 8px; color: var(--color-secondary); font-size: 13px; font-weight: 500; line-height: 20px; text-align: center; cursor: pointer; }
.crop-segment.selected span { background: white; color: var(--color-primary); box-shadow: 0 1px 3px rgb(15 23 42 / 6%); }
.crop-segment:has(input:focus-visible) span { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.crop-section .crop-slider-field:first-of-type { margin-top: 14px; }
.crop-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; width: 100%; min-width: 0; min-height: 40px; padding: 8px 12px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--color-secondary); font: inherit; font-size: 13px; font-weight: 500; line-height: 20px; white-space: normal; overflow-wrap: anywhere; text-align: center; cursor: pointer; }
.crop-button > .iconify { width: 16px; height: 16px; flex-shrink: 0; }
.crop-button-quiet:hover:not(:disabled) { color: var(--color-on-surface); background: var(--color-surface-container-low); }
.crop-button-primary { margin-top: 16px; color: white; background: var(--color-primary-container); }
.crop-button-primary:hover:not(:disabled) { background: var(--color-primary); }
.crop-button:disabled { cursor: default; }
.crop-button-primary:disabled { color: color-mix(in srgb, var(--color-primary-container) 55%, white); background: color-mix(in srgb, var(--color-primary-container) 28%, white); }
.crop-button:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.crop-secondary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 8px; }
.crop-replace-input { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

@media (hover: hover) and (pointer: fine) {
  .crop-ratio:hover { color: var(--color-on-surface); }
  .crop-segment:hover span { color: var(--color-on-surface); }
}
@media (min-width: 960px) {
  .crop-workspace { grid-template-columns: minmax(0, 1fr) 320px; gap: 24px; }
  .crop-stage { height: clamp(300px, calc(100svh - 520px), 620px); border-radius: 20px; }
  .crop-panel { padding: 20px; border-radius: 20px; }
}
@media (max-width: 639px) {
  .crop-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .crop-tool .crop-heading h1 { font-size: 34px; line-height: 1.15; }
  .crop-tool .crop-heading p { font-size: 14px; }
  .crop-ratio, .crop-segment span, .crop-button { min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  .crop-breadcrumb a, .crop-button { transition: none; }
}
</style>
