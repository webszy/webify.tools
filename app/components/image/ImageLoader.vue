<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, unref, watch, type ComputedRef } from 'vue'

const loaderFallback = {
  unable: 'Unable to load image',
  unableNamed: 'Unable to load image: {alt}',
  preparing: 'Preparing image…',
}
const injectedCopy = inject<ComputedRef<{ imageLoader?: Partial<typeof loaderFallback> }> | null>('webify-copy', null)
const loaderCopy = computed(() => ({ ...loaderFallback, ...unref(injectedCopy)?.imageLoader }))
function fillLoader(template: string, alt: string) {
  return template.replaceAll('{alt}', alt)
}

const props = withDefaults(defineProps<{
  src: string
  alt?: string
  fit?: 'contain' | 'cover'
  aspectRatio?: string | number
  loading?: 'eager' | 'lazy'
}>(), { alt: '', fit: 'contain', aspectRatio: undefined, loading: 'eager' })

const LOADER_DELAY = 140
const TEXT_DELAY = 800
const REVEAL_DURATION = 450
const FAST_REVEAL_DURATION = 120

const state = ref<'idle' | 'loading' | 'ready' | 'error'>(props.src ? 'loading' : 'idle')
const image = ref<HTMLImageElement | null>(null)
const generation = ref(0)
const ambient = ref(false)
const preparing = ref(false)
const revealing = ref(false)
let mounted = false
let decoding: HTMLImageElement | null = null
let loaderTimer: ReturnType<typeof setTimeout> | undefined
let textTimer: ReturnType<typeof setTimeout> | undefined
let revealTimer: ReturnType<typeof setTimeout> | undefined

function clearTimers() {
  clearTimeout(loaderTimer)
  clearTimeout(textTimer)
  clearTimeout(revealTimer)
}

function isCurrent(element: HTMLImageElement, token: number) {
  return mounted && token === generation.value && element === image.value && element.getAttribute('src') === props.src && state.value === 'loading'
}

function fail(element: HTMLImageElement, token: number) {
  if (!isCurrent(element, token)) return
  clearTimers()
  ambient.value = false
  preparing.value = false
  state.value = 'error'
}

async function finish(element: HTMLImageElement, token: number) {
  if (!isCurrent(element, token) || decoding === element) return
  if (!element.naturalWidth) {
    fail(element, token)
    return
  }
  decoding = element
  try {
    if (typeof element.decode === 'function') await element.decode()
  }
  catch {
    // Some browsers/formats reject decode even when the native image is usable.
  }
  if (!isCurrent(element, token)) return
  if (!element.complete || !element.naturalWidth) {
    fail(element, token)
    return
  }

  clearTimers()
  preparing.value = false
  revealing.value = true
  state.value = 'ready'
  // Readiness is immediate. This timer only removes the finished visual effects.
  revealTimer = setTimeout(() => {
    if (!mounted || token !== generation.value) return
    revealing.value = false
    ambient.value = false
  }, ambient.value ? REVEAL_DURATION : FAST_REVEAL_DURATION)
}

function onLoad(event: Event) {
  void finish(event.target as HTMLImageElement, generation.value)
}

function onError(event: Event) {
  fail(event.target as HTMLImageElement, generation.value)
}

async function start() {
  if (!props.src) return
  const token = generation.value
  loaderTimer = setTimeout(() => {
    if (token === generation.value && state.value === 'loading') ambient.value = true
  }, LOADER_DELAY)
  textTimer = setTimeout(() => {
    if (token === generation.value && state.value === 'loading') preparing.value = true
  }, TEXT_DELAY)

  await nextTick()
  const element = image.value
  // The load/error event may have fired before hydration or before listeners attached.
  if (element?.complete && isCurrent(element, token)) {
    if (element.naturalWidth > 0) void finish(element, token)
    else fail(element, token)
  }
}

watch(() => props.src, () => {
  // Invalidate pending decode synchronously, before Vue patches the next image.
  generation.value++
  clearTimers()
  decoding = null
  ambient.value = false
  preparing.value = false
  revealing.value = false
  state.value = props.src ? 'loading' : 'idle'
  if (mounted) void start()
}, { flush: 'sync' })

onMounted(() => {
  mounted = true
  void start()
})

onBeforeUnmount(() => {
  mounted = false
  generation.value++
  clearTimers()
})
</script>

<template>
  <div
    class="image-loader"
    :class="{ 'image-loader-ratio': aspectRatio != null, 'image-loader-revealing': revealing, 'image-loader-materialize': ambient }"
    :style="{ aspectRatio }"
    :data-state="state"
    :aria-busy="state === 'loading'"
  >
    <div v-if="ambient" class="image-loader-ambient" aria-hidden="true">
      <span class="image-loader-glow image-loader-glow-blue" />
      <span class="image-loader-glow image-loader-glow-indigo" />
      <span class="image-loader-glow image-loader-glow-violet" />
    </div>
    <img
      v-if="src"
      :key="generation"
      ref="image"
      class="image-loader-image"
      :src="src"
      :alt="alt"
      :loading="loading"
      decoding="async"
      :style="{ objectFit: fit }"
      :aria-hidden="state === 'error' ? true : undefined"
      @load="onLoad"
      @error="onError"
    >
    <div v-if="state === 'error'" class="image-loader-error">
      <UIcon name="i-lucide-image-off" class="image-loader-error-icon" aria-hidden="true" />
      <span>{{ loaderCopy.unable }}</span>
    </div>
    <!-- Keep the live region mounted so later status changes can be announced. -->
    <span class="image-loader-status" :class="{ 'image-loader-status-visible': preparing }" role="status" aria-live="polite" aria-atomic="true" :aria-busy="false">
      {{ state === 'error' ? (alt ? fillLoader(loaderCopy.unableNamed, alt) : loaderCopy.unable) : preparing ? loaderCopy.preparing : '' }}
    </span>
  </div>
</template>

<style scoped>
.image-loader {
  --image-reveal-blur: 12px;
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  width: 100%;
  height: 100%;
  min-width: 0;
  overflow: hidden;
}

/* Reserve a modest height when neither a ratio nor a definite parent height exists. */
.image-loader::before { content: ''; grid-area: 1 / 1; height: 12rem; }
.image-loader-ratio { height: auto; }
.image-loader-ratio::before { height: 0; }
.image-loader:not([data-state='ready']) { background: var(--color-background); }

.image-loader-image { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; }
.image-loader[data-state='ready'] .image-loader-image { opacity: 1; }
.image-loader-revealing .image-loader-image { animation: image-loader-fade 120ms ease-out; }
.image-loader-revealing.image-loader-materialize .image-loader-image { animation: image-loader-materialize 450ms cubic-bezier(.2, .65, .3, 1); }

.image-loader-ambient { position: absolute; inset: 0; overflow: hidden; pointer-events: none; background: var(--color-background); animation: image-loader-fade 180ms ease-out; }
.image-loader-glow { position: absolute; inset: -20%; opacity: .65; animation: image-loader-drift 9s ease-in-out infinite alternate; }
.image-loader-glow-blue { background: radial-gradient(ellipse at 30% 38%, color-mix(in srgb, var(--color-blue-600) 12%, transparent), transparent 66%); }
.image-loader-glow-indigo { background: radial-gradient(ellipse at 68% 44%, color-mix(in srgb, var(--color-primary-container) 11%, transparent), transparent 65%); animation-duration: 11s; animation-delay: -4s; }
.image-loader-glow-violet { background: radial-gradient(ellipse at 48% 72%, color-mix(in srgb, var(--color-primary) 8%, transparent), transparent 68%); animation-duration: 13s; animation-delay: -7s; }
.image-loader[data-state='ready'] .image-loader-ambient { animation: image-loader-dissolve 450ms ease-out forwards; }
.image-loader[data-state='ready'] .image-loader-glow { animation-play-state: paused; }

.image-loader-error { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; flex-direction: column; gap: 8px; padding: 12px; color: var(--color-on-surface-variant); font-size: 13px; text-align: center; }
.image-loader-error-icon { width: 20px; height: 20px; }
.image-loader-status { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.image-loader-status-visible { inset: 0; display: flex; justify-content: center; align-items: center; width: auto; height: auto; clip-path: none; color: var(--color-secondary); opacity: .75; font-size: 12px; }

@keyframes image-loader-drift {
  from { transform: translate3d(-3%, -2%, 0) scale(1); opacity: .5; }
  to { transform: translate3d(3%, 2%, 0) scale(1.04); opacity: .8; }
}
@keyframes image-loader-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes image-loader-dissolve { from { opacity: 1; } to { opacity: 0; } }
@keyframes image-loader-materialize {
  from { opacity: 0; filter: blur(var(--image-reveal-blur)); transform: scale(1.01); }
  to { opacity: 1; filter: blur(0); transform: scale(1); }
}

@media (max-width: 639px) {
  .image-loader { --image-reveal-blur: 6px; }
  .image-loader-glow { inset: -10%; }
  .image-loader-ambient { background: var(--color-background); }
  .image-loader-ambient span { opacity: .5; animation-name: image-loader-drift-mobile; }
}
@keyframes image-loader-drift-mobile {
  from { transform: translate3d(-2%, -1%, 0); opacity: .35; }
  to { transform: translate3d(2%, 1%, 0); opacity: .55; }
}

@media (prefers-reduced-motion: reduce) {
  .image-loader .image-loader-glow { animation: none; transform: none; }
  .image-loader-revealing.image-loader-materialize .image-loader-image { animation: image-loader-fade 120ms ease-out; }
  .image-loader[data-state='ready'] .image-loader-ambient { animation-duration: 120ms; }
}
</style>
