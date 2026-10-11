<script setup lang="ts">
import { dragToNormalized, editorBounds, hitTestRegion, initialEditorZoom, normalizedToSourcePixels, pointerToNormalized, sourcePixelsToNormalized } from '~/processing/screenshot-redactor/geometry'
import type { NormalizedRect } from '~/processing/screenshot-redactor/geometry'
import { paintRedactedImage, redactionPreviewTile } from '~/processing/screenshot-redactor/render'
import type { RedactionMode, RedactionRegion } from '~/processing/screenshot-redactor/types'
import { MAX_CANVAS_DIMENSION, MAX_PREVIEW_DPR, MIN_DRAG_CSS_PX } from '~/processing/screenshot-redactor/types'

const props = defineProps<{
  file: File
  regions: RedactionRegion[]
  selectedId: string | null
  mode: RedactionMode
  describedBy?: string
}>()

const emit = defineEmits<{
  create: [region: { type: RedactionMode, x: number, y: number, width: number, height: number }]
  select: [id: string | null]
  decoded: [size: { width: number, height: number }]
  error: []
}>()

const { t, tp } = useI18n()
const userMessage = useUserMessage()
const modeLabels = computed<Record<RedactionMode, string>>(() => ({
  solid: t('pages.redactor.solid'),
  blur: t('pages.redactor.blur'),
  pixelate: t('pages.redactor.pixelate'),
}))

const stageEl = useTemplateRef<HTMLElement>('stage')
const previewEl = useTemplateRef<HTMLCanvasElement>('preview')
const overlayEl = useTemplateRef<HTMLCanvasElement>('overlay')
const coordinateToggleEl = useTemplateRef<HTMLButtonElement>('coordinateToggle')
const coordinateFormEl = useTemplateRef<HTMLFormElement>('coordinateForm')
const bounds = reactive({ x: 0, y: 0, width: 0, height: 0 })
const draft = ref<NormalizedRect | null>(null)
const ready = ref(false)
const zoom = ref<number | null>(null)
const pan = ref(false)
const viewport = reactive({ x: 0, y: 0, width: 0, height: 0 })
const sourceSize = reactive({ width: 0, height: 0 })
const coordinatesOpen = ref(false)
const coordinates = reactive({ x: 0, y: 0, width: 1, height: 1 })
const coordinateError = ref('')
const instructionId = `redactor-editor-${useId()}`
const coordinateDraft = computed(() => coordinatesOpen.value
  ? sourcePixelsToNormalized(coordinates, sourceSize.width, sourceSize.height)
  : null)
const selectionAnnouncement = computed(() => {
  const index = props.regions.findIndex(region => region.id === props.selectedId)
  const selected = index >= 0 ? regionLabel(props.regions[index]!, index) : t('pages.redactor.noRegion')
  return `${tp('common.regionCount', props.regions.length)}. ${selected}`
})
const contentStyle = computed(() => ({
  width: `${Math.max(viewport.width, bounds.x + bounds.width)}px`,
  height: `${Math.max(viewport.height, bounds.y + bounds.height)}px`,
}))
const layerStyle = computed(() => ({
  left: `${viewport.x}px`,
  top: `${viewport.y}px`,
  width: `${viewport.width}px`,
  height: `${viewport.height}px`,
}))

interface Drawing {
  pointerId: number
  startX: number
  startY: number
  currentX: number
  currentY: number
  mode: RedactionMode
}

let bitmap: ImageBitmap | undefined
let loadToken = 0
let drawing: Drawing | null = null
let selecting: number | null = null
let moving: { pointerId: number, x: number, y: number, scrollX: number, scrollY: number } | null = null
let tileCanvas: HTMLCanvasElement | undefined
let observer: ResizeObserver | undefined
let frame = 0
let previewDirty = false
let overlayDirty = false

function contentBounds() {
  return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }
}

function requestPaint(preview: boolean, overlay: boolean) {
  previewDirty ||= preview
  overlayDirty ||= overlay
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    const paintPreview = previewDirty
    const paintOverlay = overlayDirty
    previewDirty = false
    overlayDirty = false
    if (paintPreview) drawPreview()
    if (paintOverlay) drawOverlay()
  })
}

function releaseCanvases() {
  for (const canvas of [previewEl.value, overlayEl.value, tileCanvas]) {
    if (!canvas) continue
    canvas.width = 0
    canvas.height = 0
  }
}

function measure() {
  const stage = stageEl.value
  if (!stage || !bitmap) return
  viewport.width = stage.clientWidth
  viewport.height = stage.clientHeight
  Object.assign(bounds, editorBounds(viewport.width, viewport.height, bitmap.width, bitmap.height, zoom.value))
  if (bounds.width <= viewport.width && bounds.height <= viewport.height) pan.value = false
  onScroll()
}

function onScroll() {
  const stage = stageEl.value
  if (!stage) return
  viewport.x = stage.scrollLeft
  viewport.y = stage.scrollTop
  requestPaint(true, true)
}

async function changeZoom(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  const centerX = (viewport.x + viewport.width / 2 - bounds.x) / bounds.width
  const centerY = (viewport.y + viewport.height / 2 - bounds.y) / bounds.height
  cancelDrawing()
  zoom.value = value === 'fit' ? null : Number(value)
  measure()
  await nextTick()
  stageEl.value?.scrollTo({
    left: bounds.x + centerX * bounds.width - viewport.width / 2,
    top: bounds.y + centerY * bounds.height - viewport.height / 2,
  })
  onScroll()
}

async function openCoordinates() {
  if (coordinatesOpen.value) {
    await closeCoordinates()
    return
  }
  cancelDrawing()
  coordinatesOpen.value = true
  coordinateError.value = ''
  const width = Math.min(160, sourceSize.width)
  const height = Math.min(64, sourceSize.height)
  const centerX = (viewport.x + viewport.width / 2 - bounds.x) / bounds.width * sourceSize.width
  const centerY = (viewport.y + viewport.height / 2 - bounds.y) / bounds.height * sourceSize.height
  Object.assign(coordinates, {
    x: Math.round(Math.max(0, Math.min(sourceSize.width - width, centerX - width / 2))),
    y: Math.round(Math.max(0, Math.min(sourceSize.height - height, centerY - height / 2))),
    width,
    height,
  })
  await nextTick()
  coordinateFormEl.value?.querySelector('input')?.focus()
}

async function closeCoordinates() {
  coordinatesOpen.value = false
  coordinateError.value = ''
  await nextTick()
  coordinateToggleEl.value?.focus()
}

async function addCoordinates() {
  const region = coordinateDraft.value
  if (!region) {
    coordinateError.value = 'Enter a rectangle inside the image.'
    return
  }
  emit('create', { ...region, type: props.mode })
  coordinatesOpen.value = false
  await nextTick()
  revealRegion(region)
  stageEl.value?.focus()
}

function regionLabel(region: RedactionRegion, index: number): string {
  const rect = normalizedToSourcePixels(region, sourceSize.width, sourceSize.height)
  const mode = modeLabels.value[region.type]
  const labelIndex = index + 1
  if (!rect) return t('pages.redactor.regionLabelShort', { index: labelIndex, mode })
  return t('pages.redactor.regionLabel', { index: labelIndex, mode, x: rect.x, y: rect.y, width: rect.width, height: rect.height })
}

function selectRegion(event: Event) {
  const id = (event.target as HTMLSelectElement).value || null
  emit('select', id)
  const region = props.regions.find(item => item.id === id)
  if (!region) return
  revealRegion(region)
}

function revealRegion(region: NormalizedRect) {
  stageEl.value?.scrollTo({
    left: bounds.x + (region.x + region.width / 2) * bounds.width - viewport.width / 2,
    top: bounds.y + (region.y + region.height / 2) * bounds.height - viewport.height / 2,
  })
  onScroll()
}

async function loadFile(file: File) {
  const token = ++loadToken
  bitmap?.close()
  bitmap = undefined
  ready.value = false
  draft.value = null
  drawing = null
  moving = null
  selecting = null
  coordinatesOpen.value = false
  pan.value = false
  releaseCanvases()
  try {
    const next = await createImageBitmap(file, { imageOrientation: 'from-image' })
    if (token !== loadToken) {
      next.close()
      return
    }
    if (!next.width || !next.height) {
      next.close()
      emit('error')
      return
    }
    bitmap = next
    sourceSize.width = next.width
    sourceSize.height = next.height
    ready.value = true
    emit('decoded', { width: next.width, height: next.height })
    await nextTick()
    const stage = stageEl.value
    if (stage) {
      zoom.value = initialEditorZoom(stage.clientWidth, stage.clientHeight, next.width, next.height)
      stage.scrollTo({ left: 0, top: 0 })
    }
    measure()
  }
  catch {
    if (token === loadToken) emit('error')
  }
}

function drawPreview() {
  const canvas = previewEl.value
  if (!canvas || !bitmap || viewport.width < 1 || viewport.height < 1) return
  let dpr = Math.min(window.devicePixelRatio || 1, MAX_PREVIEW_DPR)
  const layout = () => {
    const width = Math.max(1, Math.round(viewport.width * dpr))
    const height = Math.max(1, Math.round(viewport.height * dpr))
    const imageWidth = Math.max(1, Math.round(bounds.width * dpr))
    const imageHeight = Math.max(1, Math.round(bounds.height * dpr))
    const tile = redactionPreviewTile(bitmap!.width, bitmap!.height, props.regions, imageWidth, imageHeight, {
      x: Math.round((viewport.x - bounds.x) * dpr),
      y: Math.round((viewport.y - bounds.y) * dpr),
      width,
      height,
    })
    return { width, height, imageWidth, imageHeight, tile }
  }
  let view = layout()
  // A long chain of overlapping effects can need a large halo. Lower preview
  // density when necessary; editing coordinates and full-size export stay intact.
  while (view.tile.width * view.tile.height > 4_000_000 || Math.max(view.tile.width, view.tile.height) > MAX_CANVAS_DIMENSION) {
    dpr *= Math.min(0.75, Math.sqrt(4_000_000 / (view.tile.width * view.tile.height)), MAX_CANVAS_DIMENSION / Math.max(view.tile.width, view.tile.height))
    view = layout()
  }
  const { width, height, imageWidth, imageHeight, tile } = view
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return
  context.clearRect(0, 0, width, height)
  if (!tile.width || !tile.height) return
  tileCanvas ??= document.createElement('canvas')
  tileCanvas.width = tile.width
  tileCanvas.height = tile.height
  const tileContext = tileCanvas.getContext('2d', { willReadFrequently: true })
  if (!tileContext) return
  paintRedactedImage(tileContext, bitmap, bitmap.width, bitmap.height, props.regions, imageWidth, imageHeight, undefined, tile)
  context.drawImage(tileCanvas, tile.x - Math.round((viewport.x - bounds.x) * dpr), tile.y - Math.round((viewport.y - bounds.y) * dpr))
}

function strokeRegion(context: CanvasRenderingContext2D, region: NormalizedRect, provisional: boolean) {
  const x = bounds.x + region.x * bounds.width - viewport.x
  const y = bounds.y + region.y * bounds.height - viewport.y
  const width = region.width * bounds.width
  const height = region.height * bounds.height
  context.save()
  if (provisional) {
    context.fillStyle = (drawing?.mode ?? props.mode) === 'solid' ? 'rgba(17, 19, 24, 0.22)' : 'rgba(79, 70, 229, 0.1)'
    context.fillRect(x, y, width, height)
    context.setLineDash([5, 4])
  }
  else {
    context.lineWidth = 3
    context.strokeStyle = 'rgba(255, 255, 255, 0.9)'
    context.strokeRect(x + 1.5, y + 1.5, Math.max(0, width - 3), Math.max(0, height - 3))
  }
  context.lineWidth = 1.5
  context.strokeStyle = '#4f46e5'
  context.strokeRect(x + 0.75, y + 0.75, Math.max(0, width - 1.5), Math.max(0, height - 1.5))
  context.restore()
}

function drawSelectionLabel(context: CanvasRenderingContext2D, region: RedactionRegion) {
  const label = modeLabels.value[region.type]
  const x = bounds.x + region.x * bounds.width - viewport.x
  const y = bounds.y + region.y * bounds.height - viewport.y
  if (x > viewport.width || y > viewport.height || x + region.width * bounds.width < 0 || y + region.height * bounds.height < 0) return
  context.save()
  context.font = '500 11px Inter, ui-sans-serif, system-ui, sans-serif'
  context.textBaseline = 'middle'
  const boxWidth = Math.ceil(context.measureText(label).width + 12)
  const boxHeight = 18
  const boxX = Math.min(Math.max(0, x), Math.max(0, viewport.width - boxWidth))
  const boxY = y >= boxHeight + 4 ? Math.min(y - boxHeight - 4, viewport.height - boxHeight) : Math.max(0, y + 4)
  context.beginPath()
  context.roundRect(boxX, boxY, boxWidth, boxHeight, 5)
  context.fillStyle = 'rgba(79, 70, 229, 0.94)'
  context.fill()
  context.fillStyle = '#ffffff'
  context.fillText(label, boxX + 6, boxY + boxHeight / 2)
  context.restore()
}

function drawOverlay() {
  const canvas = overlayEl.value
  if (!canvas || viewport.width < 1 || viewport.height < 1) return
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_PREVIEW_DPR)
  const width = Math.max(1, Math.round(viewport.width * dpr))
  const height = Math.max(1, Math.round(viewport.height * dpr))
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const context = canvas.getContext('2d')
  if (!context) return
  context.setTransform(dpr, 0, 0, dpr, 0, 0)
  context.clearRect(0, 0, viewport.width, viewport.height)
  const selected = props.regions.find(region => region.id === props.selectedId)
  if (selected) {
    strokeRegion(context, selected, false)
    drawSelectionLabel(context, selected)
  }
  if (draft.value) strokeRegion(context, draft.value, true)
  if (coordinateDraft.value) strokeRegion(context, coordinateDraft.value, true)
}

function stagePoint(event: PointerEvent) {
  const stage = stageEl.value
  if (!stage) return
  const rect = stage.getBoundingClientRect()
  const style = getComputedStyle(stage)
  return {
    x: event.clientX - rect.left - (Number.parseFloat(style.borderLeftWidth) || 0) + stage.scrollLeft,
    y: event.clientY - rect.top - (Number.parseFloat(style.borderTopWidth) || 0) + stage.scrollTop,
  }
}

function releasePointer(pointerId: number) {
  const stage = stageEl.value
  if (stage?.hasPointerCapture(pointerId)) stage.releasePointerCapture(pointerId)
}

function finishDrawing(pointerId: number, commit: boolean) {
  if (moving?.pointerId === pointerId) {
    moving = null
    releasePointer(pointerId)
    return
  }
  if (selecting === pointerId) {
    selecting = null
    releasePointer(pointerId)
    return
  }
  if (!drawing || drawing.pointerId !== pointerId) return
  const region = commit
    ? dragToNormalized(drawing.startX, drawing.startY, drawing.currentX, drawing.currentY, contentBounds(), Math.min(MIN_DRAG_CSS_PX, bounds.width / 2, bounds.height / 2))
    : null
  const mode = drawing.mode
  drawing = null
  draft.value = null
  releasePointer(pointerId)
  requestPaint(false, true)
  if (region) emit('create', { type: mode, x: region.x, y: region.y, width: region.width, height: region.height })
}

function onPointerDown(event: PointerEvent) {
  if (!ready.value || !bitmap || event.button !== 0 || !event.isPrimary) return
  const point = stagePoint(event)
  if (!point) return
  if (point.x - viewport.x < 0 || point.y - viewport.y < 0 || point.x - viewport.x > viewport.width || point.y - viewport.y > viewport.height) return
  stageEl.value?.focus({ preventScroll: true })
  if (pan.value) {
    event.preventDefault()
    moving = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, scrollX: viewport.x, scrollY: viewport.y }
    try { stageEl.value?.setPointerCapture(event.pointerId) }
    catch { moving = null }
    return
  }
  const normalized = pointerToNormalized(point.x, point.y, contentBounds())
  if (!normalized) return
  coordinatesOpen.value = false
  event.preventDefault()
  try { stageEl.value?.setPointerCapture(event.pointerId) }
  catch { /* The pointer can disappear before capture is installed. */ }
  const hit = hitTestRegion(props.regions, normalized.x, normalized.y)
  if (hit) {
    selecting = event.pointerId
    emit('select', hit)
    return
  }
  emit('select', null)
  drawing = {
    pointerId: event.pointerId,
    startX: point.x,
    startY: point.y,
    currentX: point.x,
    currentY: point.y,
    mode: props.mode,
  }
}

function onPointerMove(event: PointerEvent) {
  if (moving?.pointerId === event.pointerId) {
    stageEl.value?.scrollTo({ left: moving.scrollX + moving.x - event.clientX, top: moving.scrollY + moving.y - event.clientY })
    onScroll()
    return
  }
  if (!drawing || drawing.pointerId !== event.pointerId) return
  const point = stagePoint(event)
  if (!point) return
  drawing.currentX = point.x
  drawing.currentY = point.y
  draft.value = dragToNormalized(drawing.startX, drawing.startY, point.x, point.y, contentBounds(), 0)
}

function onPointerUp(event: PointerEvent) {
  onPointerMove(event)
  finishDrawing(event.pointerId, true)
}

function onPointerCancel(event: PointerEvent) {
  finishDrawing(event.pointerId, false)
}

function onLostCapture(event: PointerEvent) {
  // pointerup commits first. A capture loss with no pointerup, such as unmount
  // or pointercancel arriving alone, drops the temporary rectangle afterwards.
  const pointerId = event.pointerId
  if (moving?.pointerId === pointerId) moving = null
  if (selecting === pointerId) selecting = null
  if (drawing?.pointerId !== pointerId) return
  queueMicrotask(() => {
    if (drawing?.pointerId === pointerId) finishDrawing(pointerId, false)
  })
}

function cancelDrawing(): boolean {
  const active = coordinatesOpen.value || !!moving || !!drawing
  coordinatesOpen.value = false
  if (moving) finishDrawing(moving.pointerId, false)
  if (drawing) finishDrawing(drawing.pointerId, false)
  return active
}

watch(() => props.file, file => { void loadFile(file) }, { immediate: true })
watch(() => props.regions, () => requestPaint(true, true), { deep: true })
watch(() => props.selectedId, () => requestPaint(false, true))
watch(draft, () => requestPaint(false, true))
watch([coordinateDraft, () => props.mode], () => requestPaint(false, true))

onMounted(() => {
  const stage = stageEl.value
  if (!stage) return
  observer = new ResizeObserver(() => measure())
  observer.observe(stage)
  window.addEventListener('resize', measure)
  if (bitmap) measure()
})

onBeforeUnmount(() => {
  loadToken += 1
  const pointerId = drawing?.pointerId ?? selecting ?? moving?.pointerId
  drawing = null
  selecting = null
  moving = null
  draft.value = null
  bitmap?.close()
  bitmap = undefined
  observer?.disconnect()
  window.removeEventListener('resize', measure)
  cancelAnimationFrame(frame)
  if (pointerId != null) releasePointer(pointerId)
  releaseCanvases()
})

defineExpose({ cancelDrawing })
</script>

<template>
  <div class="redactor-editor">
    <div class="redactor-view-controls">
      <label class="redactor-zoom">{{ t('pages.redactor.zoom') }}
        <select :value="zoom ?? 'fit'" :disabled="!ready" @change="changeZoom">
          <option value="fit">{{ t('pages.redactor.fit') }}</option>
          <option value="0.25">25%</option>
          <option value="0.5">50%</option>
          <option value="1">100%</option>
          <option value="2">200%</option>
        </select>
      </label>
      <button type="button" class="redactor-editor-button" :aria-pressed="pan" :disabled="!ready || (bounds.width <= viewport.width && bounds.height <= viewport.height)" @click="cancelDrawing(); pan = !pan">
        <UIcon name="i-lucide-hand" aria-hidden="true" />{{ t('pages.redactor.pan') }}
      </button>
    </div>
    <div
      ref="stage"
      class="redactor-stage"
      :class="{ 'redactor-stage-pan': pan }"
      :data-ready="ready"
      tabindex="0"
      role="group"
      :aria-label="t('pages.redactor.editor')"
      :aria-describedby="[describedBy, instructionId].filter(Boolean).join(' ')"
      @scroll="onScroll"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
      @lostpointercapture="onLostCapture"
    >
      <div class="redactor-scroll-content" :style="contentStyle">
        <canvas ref="preview" class="redactor-layer" aria-hidden="true" :style="layerStyle" />
        <canvas ref="overlay" class="redactor-layer redactor-overlay" aria-hidden="true" :style="layerStyle" />
      </div>
      <p v-if="!ready" class="redactor-stage-status" role="status">{{ t('pages.redactor.preparing') }}</p>
    </div>
    <p :id="instructionId" class="redactor-editor-hint">{{ t('pages.redactor.panHint') }}</p>
    <div class="redactor-region-controls">
      <label class="redactor-region-select">{{ t('pages.redactor.selectedRegion') }}
        <select :value="selectedId ?? ''" :disabled="!regions.length" @change="selectRegion">
          <option value="">{{ t('pages.redactor.noneSelected') }}</option>
          <option v-for="(region, index) in regions" :key="region.id" :value="region.id">{{ regionLabel(region, index) }}</option>
        </select>
      </label>
      <button ref="coordinateToggle" type="button" class="redactor-editor-button" :disabled="!ready" :aria-expanded="coordinatesOpen" @click="openCoordinates">{{ t('pages.redactor.addCoordinates') }}</button>
    </div>
    <form v-if="coordinatesOpen" ref="coordinateForm" class="redactor-coordinate-form" @submit.prevent="addCoordinates" @keydown.esc.prevent.stop="closeCoordinates">
      <fieldset>
        <legend>{{ t('pages.redactor.newRegion', { mode: modeLabels[mode] }) }}</legend>
        <div class="redactor-coordinate-fields">
          <label>{{ t('pages.redactor.x') }}<input v-model.number="coordinates.x" type="number" required min="0" :max="sourceSize.width - 1" step="1"></label>
          <label>{{ t('pages.redactor.y') }}<input v-model.number="coordinates.y" type="number" required min="0" :max="sourceSize.height - 1" step="1"></label>
          <label>{{ t('pages.redactor.width') }}<input v-model.number="coordinates.width" type="number" required min="1" :max="sourceSize.width - coordinates.x" step="1"></label>
          <label>{{ t('pages.redactor.height') }}<input v-model.number="coordinates.height" type="number" required min="1" :max="sourceSize.height - coordinates.y" step="1"></label>
        </div>
      </fieldset>
      <p class="redactor-editor-hint">{{ t('pages.redactor.coordinateHint') }}</p>
      <p v-if="coordinateError" class="redactor-coordinate-error" role="alert">{{ userMessage(coordinateError) }}</p>
      <div class="redactor-coordinate-actions">
        <button type="submit" class="redactor-editor-button">{{ t('pages.redactor.addRegion') }}</button>
        <button type="button" class="redactor-editor-button" @click="closeCoordinates">{{ t('pages.redactor.cancelRegion') }}</button>
      </div>
    </form>
    <p class="sr-only" role="status" aria-live="polite">{{ selectionAnnouncement }}</p>
  </div>
</template>

<style scoped>
.redactor-editor { min-width: 0; }
.redactor-view-controls, .redactor-region-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.redactor-view-controls { margin-bottom: 10px; }
.redactor-region-controls { margin-top: 12px; }
.redactor-zoom, .redactor-region-select { display: flex; align-items: center; gap: 8px; min-width: 0; color: var(--color-secondary); font-size: 12px; }
.redactor-region-select { flex: 1 1 240px; }
.redactor-region-select select { flex: 1; min-width: 0; width: 100%; max-width: 100%; }
.redactor-editor select, .redactor-editor input { min-height: 36px; padding: 6px 8px; border: 1px solid var(--color-outline-variant); border-radius: 8px; background: white; color: var(--color-on-surface); font: inherit; font-size: 13px; }
.redactor-editor-button { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; gap: 6px; min-height: 36px; padding: 7px 10px; border: 1px solid var(--color-outline-variant); border-radius: 8px; background: white; color: var(--color-on-surface); font: inherit; font-size: 12px; }
.redactor-editor-button > .iconify { width: 15px; height: 15px; }
.redactor-editor-button[aria-pressed='true'] { border-color: var(--color-primary-container); color: var(--color-primary); background: var(--color-surface-container-low); }
.redactor-editor-button:disabled, .redactor-editor select:disabled { color: var(--color-outline); cursor: not-allowed; }
.redactor-editor-button:hover:not(:disabled) { background: var(--color-surface-container-low); }
.redactor-editor :is(button, select, input):focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.redactor-editor-hint { margin: 8px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.redactor-coordinate-form { margin-top: 12px; padding: 14px; border: 1px solid var(--color-outline-variant); border-radius: 12px; background: white; }
.redactor-coordinate-form fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
.redactor-coordinate-form legend { margin-bottom: 10px; color: var(--color-on-surface); font-size: 13px; font-weight: 500; }
.redactor-coordinate-fields { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.redactor-coordinate-fields label { display: flex; flex-direction: column; gap: 4px; min-width: 0; color: var(--color-secondary); font-size: 12px; }
.redactor-coordinate-fields input { width: 100%; min-width: 0; }
.redactor-coordinate-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.redactor-coordinate-error { margin: 8px 0 0; color: var(--color-error); font-size: 12px; }
.redactor-scroll-content { position: relative; }
.redactor-stage {
  position: relative;
  width: 100%;
  height: clamp(320px, calc(100svh - 420px), 480px);
  min-height: 240px;
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 50%, transparent);
  border-radius: 20px;
  background: #f7f8fa;
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 85%), 0 2px 16px rgb(15 23 42 / 4%);
  user-select: none;
  -webkit-user-select: none;
}
.redactor-stage[data-ready='true'] { cursor: crosshair; }
.redactor-stage:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 3px; }
.redactor-stage.redactor-stage-pan { cursor: grab; }
.redactor-layer { position: absolute; display: block; touch-action: none; }
.redactor-layer:not(.redactor-overlay) { box-shadow: 0 0 0 1px rgb(15 23 42 / 6%), 0 1px 4px rgb(15 23 42 / 6%); }
.redactor-overlay { pointer-events: none; }
.redactor-stage-status {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  margin: 0;
  color: var(--color-secondary);
  font-size: 13px;
  line-height: 20px;
  pointer-events: none;
}
@media (min-width: 960px) {
  .redactor-stage { height: clamp(440px, min(68vh, calc(100svh - 520px)), 720px); min-height: 440px; }
}
@media (max-width: 639px) {
  .redactor-stage { height: clamp(240px, 62vw, 420px); min-height: 240px; border-radius: 18px; }
  .redactor-editor-button, .redactor-editor select, .redactor-editor input { min-height: 44px; }
  .redactor-coordinate-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
