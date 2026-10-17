<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { PdfDocument, PdfPageView } from '~/processing/document-viewer/pdf'

/**
 * One rendered PDF page.
 *
 * The page is drawn onto a canvas — a bitmap, which cannot execute anything — and
 * the only interactive element is a link overlay built here, from URLs that already
 * passed the viewer's URL policy. Every anchor is created by Webify with
 * `target="_blank"` and `rel="noopener noreferrer"`, so a link in a document can
 * open a new tab but can never navigate this page.
 *
 * Rendering is deferred until the page scrolls near the viewport, so opening a
 * 400-page PDF does not rasterise 400 bitmaps up front.
 */

const props = defineProps<{
  pdf: PdfDocument
  pageNumber: number
  /** Target width in CSS pixels. */
  width: number
  /** Template with `{page}` and `{total}`, used for the link's accessible name. */
  linkLabelTemplate: string
  totalPages: number
}>()

const root = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const view = shallowRef<PdfPageView | null>(null)
const failed = ref(false)
const visible = ref(false)

let controller: AbortController | null = null
let observer: IntersectionObserver | null = null
let debounce: ReturnType<typeof setTimeout> | undefined
let generation = 0

/** A4 portrait, used only to reserve space before the real height is known. */
const PLACEHOLDER_RATIO = 1.414

function fillTemplate(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => key in vars ? String(vars[key]) : match)
}

async function render() {
  const element = canvas.value
  if (!element || props.width <= 0 || !visible.value) return

  generation += 1
  const token = generation
  controller?.abort()
  const current = new AbortController()
  controller = current

  try {
    const result = await props.pdf.renderPage(props.pageNumber, element, props.width, current.signal)
    if (token !== generation || current.signal.aborted) return
    view.value = result
    failed.value = false
  }
  catch {
    if (token !== generation || current.signal.aborted) return
    failed.value = true
  }
}

function scheduleRender() {
  clearTimeout(debounce)
  debounce = setTimeout(() => void render(), 140)
}

onMounted(() => {
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      visible.value = true
      void render()
    }
  }, { rootMargin: '640px 0px' })
  if (root.value) observer.observe(root.value)
})

watch(() => props.width, scheduleRender)

onBeforeUnmount(() => {
  generation += 1
  clearTimeout(debounce)
  controller?.abort()
  observer?.disconnect()
  observer = null
})
</script>

<template>
  <figure
    ref="root"
    class="dv-pdf-page"
    :style="{ minHeight: width > 0 ? `${Math.round(width * PLACEHOLDER_RATIO)}px` : undefined }"
  >
    <div class="dv-pdf-canvas-wrap">
      <canvas ref="canvas" class="dv-pdf-canvas" :aria-label="fillTemplate(linkLabelTemplate, { page: pageNumber, total: totalPages })" />
      <div v-if="view?.links.length" class="dv-pdf-links">
        <a
          v-for="(link, index) in view.links"
          :key="`${link.url}-${index}`"
          class="dv-pdf-link"
          :href="link.url"
          target="_blank"
          rel="noopener noreferrer"
          :title="link.url"
          :aria-label="`${link.url}`"
          :style="{ left: `${link.left}px`, top: `${link.top}px`, width: `${link.width}px`, height: `${link.height}px` }"
        />
      </div>
      <p v-if="failed" class="dv-pdf-failed" role="status">
        <UIcon name="i-lucide-circle-alert" aria-hidden="true" />
      </p>
    </div>
  </figure>
</template>

<style scoped>
.dv-pdf-page { margin: 0; }
.dv-pdf-canvas-wrap {
  position: relative;
  display: inline-block;
  max-width: 100%;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent);
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 1px 2px rgb(11 28 48 / 5%);
}
.dv-pdf-canvas { display: block; max-width: 100%; height: auto; border-radius: 11px; }
.dv-pdf-links { position: absolute; inset: 0; pointer-events: none; }
.dv-pdf-link {
  position: absolute;
  pointer-events: auto;
  border-radius: 3px;
  background: color-mix(in srgb, var(--color-primary-container) 12%, transparent);
  transition: background 160ms ease;
}
.dv-pdf-link:hover, .dv-pdf-link:focus-visible { background: color-mix(in srgb, var(--color-primary-container) 26%, transparent); outline: none; }
.dv-pdf-link:focus-visible { box-shadow: 0 0 0 2px var(--color-primary-container); }
.dv-pdf-failed { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; color: var(--color-secondary); }
.dv-pdf-failed > * { width: 20px; height: 20px; }
</style>
