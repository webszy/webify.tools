<script setup lang="ts">
/**
 * Plain-text surface.
 *
 * A text file is rendered with a text interpolation and nothing else. No element is
 * created to interpret the content, so `<script>alert(1)</script>` inside a `.txt`
 * file is displayed as those exact characters. This is the one renderer where the
 * absence of a sanitizer is the guarantee rather than a gap.
 */

defineProps<{
  text: string
  title: string
}>()
</script>

<template>
  <div class="dv-text" role="region" :aria-label="title">
    <pre class="dv-text-body">{{ text }}</pre>
  </div>
</template>

<style scoped>
.dv-text {
  width: 100%;
  max-height: 72vh;
  min-height: 320px;
  overflow: auto;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent);
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 1px 2px rgb(11 28 48 / 5%);
}

.dv-text-body {
  margin: 0;
  padding: 24px 26px;
  color: var(--color-on-surface);
  font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  tab-size: 4;
}

@media (max-width: 639px) {
  .dv-text { border-radius: 14px; }
  .dv-text-body { padding: 18px 16px; font-size: 12.5px; }
}
</style>
