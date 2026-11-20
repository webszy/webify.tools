<script setup lang="ts">
import { openSpriteLighting } from '~/processing/sprite-normal-map/lighting'

const props = defineProps<{
  file: File
  normal: Blob
  directx: boolean
  width: number
  height: number
  displayWidth: number
  displayHeight: number
}>()

const { t, htmlLang } = useI18n()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const lightHelp = useId()
const ready = ref(false)
const issue = ref('')
const initialPosition = { x: 0.22, y: 0.22 }
const light = ref({ ...initialPosition })
const intensity = ref(1)
let renderer: ReturnType<typeof openSpriteLighting>
let colorReady: Promise<void> | undefined
let renderedDirectx = false
let animationFrame = 0
let activePointer: number | undefined

function draw() {
  if (!ready.value || animationFrame) return
  animationFrame = requestAnimationFrame(() => {
    animationFrame = 0
    renderer?.draw(light.value.x, light.value.y, intensity.value, renderedDirectx)
  })
}

async function upload(kind: 'color' | 'normal', blob: Blob, isCurrent: () => boolean) {
  const bitmap = await createImageBitmap(blob, {
    imageOrientation: 'none',
    premultiplyAlpha: 'none',
    colorSpaceConversion: kind === 'normal' ? 'none' : 'default',
  })
  try {
    if (isCurrent()) renderer?.upload(kind, bitmap)
  }
  finally {
    bitmap.close()
  }
}

watch([canvas, () => props.normal], async ([element, normal], _old, onCleanup) => {
  if (!element || issue.value) return
  let current = true
  onCleanup(() => { current = false })
  const format = props.directx
  try {
    renderer ??= openSpriteLighting(element)
    if (!renderer) {
      issue.value = 'webglUnavailable'
      return
    }
    const activeRenderer = renderer
    colorReady ??= upload('color', props.file, () => renderer === activeRenderer)
    await colorReady
    if (!current) return
    await upload('normal', normal, () => current && renderer === activeRenderer)
    if (!current || renderer !== activeRenderer) return
    renderedDirectx = format
    ready.value = true
    draw()
  }
  catch {
    if (current) previewFailed()
  }
}, { flush: 'post' })

watch([light, intensity], draw)

function previewFailed() {
  issue.value = 'lightingFailed'
  ready.value = false
  renderer?.dispose()
  renderer = null
}

function moveLight(event: PointerEvent) {
  const bounds = canvas.value?.getBoundingClientRect()
  if (bounds?.width && bounds.height) {
    setPosition((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height)
  }
}

function setPosition(x: number, y: number) {
  light.value = { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) }
}

function startPointer(event: PointerEvent) {
  if (!ready.value || event.button !== 0 || activePointer != null) return
  activePointer = event.pointerId
  if (event.currentTarget instanceof HTMLElement) {
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  moveLight(event)
}

function finishPointer(event: PointerEvent) {
  if (event.pointerId === activePointer) activePointer = undefined
}

function moveWithKeys(event: KeyboardEvent) {
  const movement = { ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1] } as const
  const delta = movement[event.key as keyof typeof movement]
  if (!delta || !ready.value) return
  event.preventDefault()
  setPosition(light.value.x + delta[0] * 0.05, light.value.y + delta[1] * 0.05)
}

onBeforeUnmount(() => {
  cancelAnimationFrame(animationFrame)
  renderer?.dispose()
  renderer = null
})
</script>

<template>
  <div v-show="!issue" class="lighting-scroll">
    <div
      class="lighting-pixels"
      :style="{ width: `${displayWidth}px`, height: `${displayHeight}px` }"
      :tabindex="ready ? 0 : undefined"
      :aria-describedby="ready ? lightHelp : undefined"
      role="group"
      @keydown="moveWithKeys"
      @pointerdown="startPointer"
      @pointermove="activePointer === $event.pointerId && moveLight($event)"
      @pointerup="finishPointer"
      @pointercancel="finishPointer"
      @lostpointercapture="finishPointer"
    >
      <canvas
        ref="canvas"
        :width="width"
        :height="height"
        :aria-label="t('pages.spriteNormals.lighting')"
        @webglcontextlost="previewFailed"
      />
      <span
        v-if="ready"
        class="light-marker"
        aria-hidden="true"
        :style="{ left: `${light.x * 100}%`, top: `${light.y * 100}%` }"
      />
    </div>
  </div>
  <div v-if="issue" class="lighting-message" role="status">{{ t(`pages.spriteNormals.${issue}`) }}</div>
  <div v-else-if="ready" class="lighting-controls">
    <p :id="lightHelp" class="lighting-help">{{ t('pages.spriteNormals.lightMove') }}</p>
    <label>
      <span>{{ t('pages.spriteNormals.intensity') }} · {{ intensity.toLocaleString(htmlLang) }}</span>
      <input v-model.number="intensity" type="range" min="0" max="2" step="0.05">
    </label>
    <button type="button" class="tool-page-button tool-page-button-quiet" @click="light = { ...initialPosition }">
      {{ t('pages.spriteNormals.resetLight') }}
    </button>
  </div>
</template>

<style scoped>
.lighting-scroll { display: flex; height: var(--sprite-stage-height); overflow: auto; }
.lighting-pixels { position: relative; flex: none; margin: auto; cursor: crosshair; touch-action: none; }
.lighting-pixels:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
.lighting-pixels canvas { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
.light-marker { position: absolute; width: 12px; height: 12px; border: 2px solid white; border-radius: 50%; box-shadow: 0 0 0 1px #0f172a; transform: translate(-50%, -50%); pointer-events: none; }
.lighting-message { min-height: var(--sprite-stage-height); display: grid; place-content: center; padding: 16px; color: var(--color-on-surface); text-align: center; font-size: 13px; }
.lighting-controls { display: flex; flex-wrap: wrap; align-items: end; gap: 8px 16px; padding: 8px 12px 4px; background: var(--color-surface-container-low); }
.lighting-help { flex: 1 0 100%; }
.lighting-controls label { display: grid; flex: 1 0 120px; gap: 4px; padding: 8px 0; min-width: 0; font-size: 13px; }
.lighting-controls input { max-width: 100%; accent-color: var(--color-primary); }
</style>
