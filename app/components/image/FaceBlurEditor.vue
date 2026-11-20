<script setup lang="ts">
import type { FaceArea, FaceBlurImage } from '~/processing/face-blur/image'
import { scaledSize } from '~/processing/face-blur/image'
import { type EffectSettings, paintFaceBlur } from '~/processing/face-blur/render'
import { containBounds, dragToNormalized, type NormalizedRect } from '~/processing/screenshot-redactor/geometry'

const props = defineProps<{
  source: FaceBlurImage
  areas: FaceArea[]
  active: number | null
  drawing: boolean
  before: boolean
  settings: EffectSettings
}>()
const emit = defineEmits<{
  activate: [id: number]
  toggle: [id: number]
  adjust: [id: number, rect: NormalizedRect]
  add: [rect: NormalizedRect]
  cancel: []
  previewError: [failed: boolean]
}>()
const { t } = useI18n()
const stage = useTemplateRef('stage')
const image = useTemplateRef('image')
const canvas = useTemplateRef('canvas')
const dimensions = shallowRef({ width: 0, height: 0 })
const fit = computed(() => containBounds(dimensions.value.width, dimensions.value.height, props.source.width, props.source.height))
const resolution = computed(() => scaledSize(props.source.width, props.source.height, 1280))
const helpId = useId()
let observer: ResizeObserver | undefined
let scratch: HTMLCanvasElement | undefined
let frame = 0

interface Gesture {
  pointer: number
  kind: 'draw' | 'move' | 'resize'
  x: number
  y: number
  area?: FaceArea
}
let gesture: Gesture | undefined
const draft = shallowRef<NormalizedRect | null>(null)
const draftId = ref<number | null>(null)
const previewAreas = computed(() => props.before ? [] : props.areas.map(area => draftId.value === area.id && draft.value ? { ...area, ...draft.value } : area))

function styleFor(rect: NormalizedRect) {
  return { left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.width * 100}%`, height: `${rect.height * 100}%` }
}

function render() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    const output = canvas.value
    if (!output) return
    scratch ??= document.createElement('canvas')
    try {
      paintFaceBlur(output, scratch, props.source, previewAreas.value, props.settings)
      emit('previewError', false)
    }
    catch {
      output.getContext('2d')?.clearRect(0, 0, output.width, output.height)
      emit('previewError', true)
    }
  })
}

function start(event: PointerEvent, kind: Gesture['kind'], area?: FaceArea) {
  if (!event.isPrimary || event.button !== 0 || gesture || !image.value || props.before) return
  if ((kind === 'draw') !== props.drawing) return
  const bounds = image.value.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  if (area) emit('activate', area.id)
  image.value.setPointerCapture(event.pointerId)
  gesture = { pointer: event.pointerId, kind, x: event.clientX - bounds.left, y: event.clientY - bounds.top, area }
  draftId.value = area?.id ?? null
}

function clamp(value: number, low: number, high: number) {
  return Math.max(low, Math.min(high, value))
}

function adjusted(area: FaceArea, dx: number, dy: number, resize: boolean, width: number, height: number): NormalizedRect {
  if (resize) {
    return {
      x: area.x, y: area.y,
      width: clamp(area.width + dx, Math.min(area.width, 8 / width), 1 - area.x),
      height: clamp(area.height + dy, Math.min(area.height, 8 / height), 1 - area.y),
    }
  }
  return { x: clamp(area.x + dx, 0, 1 - area.width), y: clamp(area.y + dy, 0, 1 - area.height), width: area.width, height: area.height }
}

function nextRect(event: PointerEvent, final: boolean) {
  if (!gesture || event.pointerId !== gesture.pointer || !image.value) return null
  const bounds = image.value.getBoundingClientRect()
  const { width, height } = bounds
  if (!width || !height) return null
  const x = event.clientX - bounds.left
  const y = event.clientY - bounds.top
  if (gesture.kind === 'draw') {
    const min = final ? Math.min(8, width / 4, height / 4) : 0
    return dragToNormalized(gesture.x, gesture.y, x, y, { x: 0, y: 0, width, height }, min)
  }
  if (gesture.area && Math.hypot(x - gesture.x, y - gesture.y) >= 4) {
    return adjusted(gesture.area, (x - gesture.x) / width, (y - gesture.y) / height, gesture.kind === 'resize', width, height)
  }
  return null
}

function move(event: PointerEvent) {
  if (gesture?.pointer === event.pointerId) draft.value = nextRect(event, false)
}

function clearGesture(event?: PointerEvent) {
  if (event && gesture?.pointer !== event.pointerId) return
  const pointer = gesture?.pointer
  gesture = undefined
  if (pointer != null && image.value?.hasPointerCapture(pointer)) image.value.releasePointerCapture(pointer)
  draft.value = null
  draftId.value = null
}

function finish(event: PointerEvent) {
  const current = gesture
  if (current?.pointer !== event.pointerId) return
  const rect = nextRect(event, true)
  clearGesture()
  if (current.kind === 'draw' && rect) emit('add', rect)
  if (!current.area) return
  if (rect) emit('adjust', current.area.id, rect)
  else if (current.kind === 'move') emit('toggle', current.area.id)
}

function keyboard(event: KeyboardEvent, area: FaceArea) {
  const key = event.key
  const bounds = image.value?.getBoundingClientRect()
  if (!bounds?.width || !bounds.height || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) return
  event.preventDefault()
  const dx = ((key === 'ArrowLeft' ? -1 : Number(key === 'ArrowRight')) * 8) / bounds.width
  const dy = ((key === 'ArrowUp' ? -1 : Number(key === 'ArrowDown')) * 8) / bounds.height
  emit('adjust', area.id, adjusted(area, dx, dy, event.shiftKey, bounds.width, bounds.height))
}

function stageKey(event: KeyboardEvent) {
  if (!props.drawing) return
  if (event.key === 'Escape') emit('cancel')
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    emit('add', { x: 0.375, y: 0.375, width: 0.25, height: 0.25 })
  }
}

watch(() => [props.before, props.drawing], () => {
  clearGesture()
  if (props.drawing) {
    void nextTick(() => {
      stage.value?.scrollIntoView({ block: 'nearest' })
      image.value?.focus({ preventScroll: true })
    })
  }
})
watch([canvas, previewAreas, () => props.settings], render, { flush: 'post' })
onMounted(() => {
  const host = stage.value
  if (!host) return
  observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    clearGesture()
    dimensions.value = { width: entry.contentRect.width, height: entry.contentRect.height }
  })
  observer.observe(host)
  render()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  clearGesture()
  cancelAnimationFrame(frame)
  if (canvas.value) canvas.value.width = canvas.value.height = 0
  if (scratch) scratch.width = scratch.height = 0
})
</script>

<template>
  <div
    ref="stage" class="face-stage" role="group" :aria-label="t('pages.faceBlur.preview')"
    :aria-describedby="helpId"
  >
    <p :id="helpId" class="sr-only">{{ t('pages.faceBlur.keyboard') }}</p>
    <div
      ref="image" class="face-image" :class="{ 'is-drawing': drawing }"
      :style="{ left: `${fit.x}px`, top: `${fit.y}px`, width: `${fit.width}px`, height: `${fit.height}px` }"
      :tabindex="drawing ? 0 : undefined" :aria-label="drawing ? t('pages.faceBlur.drawHint') : undefined"
      @pointerdown.self="start($event, 'draw')" @pointermove="move" @pointerup="finish"
      @pointercancel="clearGesture" @lostpointercapture="clearGesture" @keydown.self="stageKey"
    >
      <canvas ref="canvas" :width="resolution.width" :height="resolution.height" aria-hidden="true" />
      <template v-if="!before && !drawing">
        <div
          v-for="(area, index) in previewAreas" :key="area.id" class="face-region"
          :class="{ 'is-selected': area.selected, 'is-active': area.id === active }" :style="styleFor(area)"
        >
          <button
            type="button" class="face-box" :aria-pressed="area.selected"
            :aria-label="t(area.kind === 'face' ? 'pages.faceBlur.faceNumber' : 'pages.faceBlur.areaNumber', { count: index + 1 })"
            @focus="emit('activate', area.id)" @pointerdown.stop="start($event, 'move', area)"
            @click="$event.detail === 0 && emit('toggle', area.id)"
            @keydown="keyboard($event, area)"
          >
            <span aria-hidden="true">{{ index + 1 }}</span>
          </button>
          <span
            v-if="area.id === active" class="face-resize" aria-hidden="true"
            @pointerdown.stop="start($event, 'resize', area)"
          />
        </div>
      </template>
      <div v-if="drawing && draft" class="face-draft" :style="styleFor(draft)" />
    </div>
  </div>
</template>

<style scoped>
.face-stage {
  position: relative;
  min-width: 0;
  height: clamp(270px, 43vw, 560px);
  overflow: hidden;
  border: 1px solid var(--color-outline-variant);
  border-radius: 16px;
  background: var(--color-surface-container-low);
}
.face-image {
  position: absolute;
  isolation: isolate;
  background:
    conic-gradient(var(--color-surface-container-high) 25%, var(--color-surface-container-lowest) 0 50%, var(--color-surface-container-high) 0 75%, var(--color-surface-container-lowest) 0)
    0 0 / 16px 16px;
}
.face-image canvas { display: block; width: 100%; height: 100%; pointer-events: none; }
.face-image.is-drawing { cursor: crosshair; touch-action: none; }
.face-image:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: -2px; }
.face-region, .face-draft { position: absolute; }
.face-region.is-active { z-index: 1; }
.face-box, .face-draft {
  border: 2px dashed white;
  box-shadow: inset 0 0 0 1px #111318, 0 0 0 1px #111318;
  border-radius: 3px;
}
.face-box { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: move; }
.face-region.is-selected .face-box, .face-draft { border-style: solid; border-color: #c4b8ff; }
.face-box:focus-visible { outline: 2px solid #ffe699; outline-offset: 2px; }
.face-box span {
  position: absolute;
  inset: 0 auto auto 0;
  padding: 0 3px;
  background: #19152c;
  color: #fff;
  font-size: 10px;
  line-height: 1.3;
}
.face-resize {
  position: absolute;
  right: -10px;
  bottom: -10px;
  width: 32px;
  height: 32px;
  display: grid;
  place-items: end;
  touch-action: none;
  cursor: nwse-resize;
}
.face-resize::after { content: ''; width: 13px; height: 13px; margin: 8px; border: 1px solid #19152c; border-radius: 3px; background: #fff; }
.face-draft { pointer-events: none; }
</style>
