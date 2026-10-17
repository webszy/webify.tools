<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PdfDocument } from '~/processing/document-viewer/pdf'

/**
 * The PDF reading surface.
 *
 * Pages are laid out in one scroll container and rendered lazily as they come near
 * the viewport, so page count does not drive cost. Nothing from the file reaches
 * the DOM: a page is a canvas, and the only elements added are the link overlays
 * each page builds from already-validated URLs.
 */

const props = defineProps<{
  pdf: PdfDocument
  totalPages: number
  title: string
  /** Template with `{page}` and `{total}`. */
  pageLabelTemplate: string
  previousLabel: string
  nextLabel: string
}>()

const scroller = ref<HTMLElement | null>(null)
const track = ref<HTMLElement | null>(null)
const width = ref(0)
const current = ref(1)

/** Horizontal padding of the scroll container, excluded from the page width. */
const SCROLL_PADDING = 24
/** Never render a page wider than this: beyond it the preview stops being readable. */
const MAX_PAGE_WIDTH = 1000

let resize: ResizeObserver | null = null
let frame = 0

function fillTemplate(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => key in vars ? String(vars[key]) : match)
}

const indicator = computed(() => fillTemplate(props.pageLabelTemplate, { page: current.value, total: props.totalPages }))

function measure() {
  const element = scroller.value
  if (!element) return
  const available = element.clientWidth - SCROLL_PADDING * 2
  width.value = Math.max(180, Math.min(available, MAX_PAGE_WIDTH))
}

function pages(): HTMLElement[] {
  const element = track.value
  return element ? Array.from(element.children) as HTMLElement[] : []
}

function trackCurrent() {
  frame = 0
  const element = scroller.value
  if (!element) return
  const top = element.scrollTop
  const list = pages()
  let page = 1
  for (let index = 0; index < list.length; index += 1) {
    if (list[index]!.offsetTop - 12 <= top) page = index + 1
    else break
  }
  current.value = page
}

function onScroll() {
  if (frame) return
  frame = requestAnimationFrame(trackCurrent)
}

function goTo(page: number) {
  const element = scroller.value
  const target = pages()[page - 1]
  if (!element || !target) return
  element.scrollTo({ top: Math.max(0, target.offsetTop - 12), behavior: 'smooth' })
}

function step(delta: number) {
  goTo(Math.min(props.totalPages, Math.max(1, current.value + delta)))
}

onMounted(() => {
  measure()
  resize = new ResizeObserver(measure)
  if (scroller.value) resize.observe(scroller.value)
})

watch(() => props.pdf, () => {
  current.value = 1
  if (scroller.value) scroller.value.scrollTop = 0
})

onBeforeUnmount(() => {
  if (frame) cancelAnimationFrame(frame)
  resize?.disconnect()
  resize = null
})
</script>

<template>
  <div class="dv-pdf" role="region" :aria-label="title">
    <div class="dv-pdf-toolbar">
      <button type="button" class="dv-pdf-step" :disabled="current <= 1" :aria-label="previousLabel" @click="step(-1)">
        <UIcon name="i-lucide-chevron-up" aria-hidden="true" />
      </button>
      <p class="dv-pdf-indicator" aria-live="polite">{{ indicator }}</p>
      <button type="button" class="dv-pdf-step" :disabled="current >= totalPages" :aria-label="nextLabel" @click="step(1)">
        <UIcon name="i-lucide-chevron-down" aria-hidden="true" />
      </button>
    </div>

    <div ref="scroller" class="dv-pdf-scroll" tabindex="0" @scroll.passive="onScroll">
      <div ref="track" class="dv-pdf-track">
        <DocumentPdfPage
          v-for="page in totalPages"
          :key="page"
          :pdf="pdf"
          :page-number="page"
          :total-pages="totalPages"
          :width="width"
          :link-label-template="pageLabelTemplate"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.dv-pdf { display: flex; flex-direction: column; gap: 10px; }
.dv-pdf-toolbar { display: flex; align-items: center; justify-content: center; gap: 10px; }
.dv-pdf-indicator { margin: 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; }
.dv-pdf-step {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 70%, transparent);
  border-radius: 9px;
  background: white;
  color: var(--color-on-surface);
  transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
}
.dv-pdf-step > * { width: 16px; height: 16px; }
.dv-pdf-step:hover:not(:disabled) { background: var(--color-surface-container-low); border-color: color-mix(in srgb, var(--color-primary-container) 32%, transparent); color: var(--color-primary); }
.dv-pdf-step:disabled { opacity: .4; }
.dv-pdf-step:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }

.dv-pdf-scroll {
  max-height: 76vh;
  overflow: auto;
  padding: 20px 24px 28px;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent);
  border-radius: 16px;
  background: var(--color-surface-container-low);
  box-shadow: inset 0 1px 2px rgb(11 28 48 / 4%);
}
.dv-pdf-scroll:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.dv-pdf-track { position: relative; display: flex; flex-direction: column; align-items: center; gap: 18px; }

@media (max-width: 639px) {
  .dv-pdf-scroll { max-height: 68vh; padding: 14px 12px 20px; border-radius: 14px; }
  .dv-pdf-track { gap: 14px; }
}
@media (prefers-reduced-motion: reduce) {
  .dv-pdf-step { transition: none; }
}
</style>
