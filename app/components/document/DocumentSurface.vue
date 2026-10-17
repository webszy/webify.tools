<script setup lang="ts">
import { computed } from 'vue'
import { buildSurfaceDocument, SURFACE_SANDBOX } from '~/processing/document-viewer/surface'

/**
 * The sandboxed document surface.
 *
 * Sanitized document markup goes here and nowhere else. The iframe carries an empty
 * `sandbox`, which withholds every capability at once — scripts, forms, popups,
 * navigation, downloads — and gives the frame an opaque origin, so the document
 * cannot reach Webify's DOM, cookies, storage or application state even if the
 * markup somehow survived sanitization intact.
 *
 * The frame is intentionally not resizable to its content: measuring the content
 * would require reaching into it, which the opaque origin exists to prevent. It
 * scrolls instead.
 */

const props = defineProps<{
  /** Markup produced by the Document Viewer pipeline. Never raw file content. */
  html: string
  /** Accessible name for the frame. */
  title: string
  lang?: string
}>()

const srcdoc = computed(() => buildSurfaceDocument(props.html, props.lang ?? 'en'))
</script>

<template>
  <iframe
    class="dv-surface"
    :srcdoc="srcdoc"
    :sandbox="SURFACE_SANDBOX"
    :title="title"
    referrerpolicy="no-referrer"
  />
</template>

<style scoped>
.dv-surface {
  display: block;
  width: 100%;
  min-height: 560px;
  height: 72vh;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent);
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 1px 2px rgb(11 28 48 / 5%);
}

@media (max-width: 639px) {
  .dv-surface { min-height: 420px; height: 64vh; border-radius: 14px; }
}
</style>
