<script setup lang="ts">
import type { DocTextBlock } from '~/processing/document-viewer/types'

/**
 * Structured surface for legacy `.doc` text.
 *
 * Blocks come out of the parser as plain strings and are rendered as `<p>`
 * elements created by Vue. There is no markup stage in this path at all: the file
 * cannot contribute a tag, an attribute or a URL, because nothing it contains is
 * ever interpreted as markup.
 */

defineProps<{
  blocks: readonly DocTextBlock[]
  title: string
}>()
</script>

<template>
  <div class="dv-blocks" role="region" :aria-label="title">
    <p v-for="(block, index) in blocks" :key="index" class="dv-block">{{ block.text }}</p>
  </div>
</template>

<style scoped>
.dv-blocks {
  width: 100%;
  max-height: 72vh;
  min-height: 320px;
  overflow: auto;
  padding: 28px 32px 32px;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent);
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 1px 2px rgb(11 28 48 / 5%);
}

.dv-block {
  margin: 0 0 14px;
  color: var(--color-on-surface);
  font-size: 15px;
  line-height: 1.75;
  overflow-wrap: anywhere;
}

.dv-block:last-child { margin-bottom: 0; }

@media (max-width: 639px) {
  .dv-blocks { padding: 20px 18px 24px; border-radius: 14px; }
  .dv-block { font-size: 14.5px; }
}
</style>
