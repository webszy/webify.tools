<script setup lang="ts">
import type { PrintLayoutResult } from '~/utils/print-layout'
import { getPrintImageDisplay, type PrintPreviewImage } from '~/utils/smart-print-display'

const props = defineProps<{
  result: PrintLayoutResult | null
  images: Readonly<Record<string, PrintPreviewImage>>
  error?: string
}>()
const { t, messages } = useI18n()
const copy = computed(() => messages.value.pages.smartPrint)
const previewId = useId()
const pageIndex = ref(0)
const pageCount = computed(() => props.result?.pages.length ?? 0)
watch(pageCount, count => { pageIndex.value = Math.max(0, Math.min(pageIndex.value, count - 1)) }, { flush: 'sync' })
const page = computed(() => props.result?.pages[pageIndex.value])
const items = computed(() => page.value?.items.flatMap(item => {
  const image = props.images[item.imageId]
  return image ? [{ item, image, display: getPrintImageDisplay(item) }] : []
}) ?? [])
const pageLabel = computed(() => t('pages.smartPrint.pageOf', { current: pageIndex.value + 1, total: pageCount.value }))
</script>

<template>
  <section class="print-preview" :aria-labelledby="`${previewId}-heading`">
    <div class="print-preview-heading">
      <h2 :id="`${previewId}-heading`">{{ copy.preview }}</h2>
      <span v-if="page">A4 · {{ page.widthMm }} × {{ page.heightMm }} mm</span>
    </div>
    <div v-if="page" class="print-preview-stage">
      <!-- One viewBox unit is one layout millimeter; CSS only scales the whole sheet. -->
      <svg class="print-preview-paper" :viewBox="`0 0 ${page.widthMm} ${page.heightMm}`" :width="page.widthMm" :height="page.heightMm" role="img" :aria-label="pageLabel" data-print-paper>
        <image v-for="entry in items" :key="entry.item.imageId" :data-preview-image-id="entry.item.imageId" :href="entry.image.previewUrl" v-bind="entry.display" preserveAspectRatio="xMidYMid meet">
          <title>{{ entry.image.name }}</title>
        </image>
      </svg>
    </div>
    <div v-else class="print-preview-empty" :role="error ? 'alert' : undefined">
      <UIcon name="i-lucide-file-image" aria-hidden="true" />
      <p>{{ error || copy.previewEmpty }}</p>
      <p v-if="!error">{{ copy.previewStart }}</p>
    </div>
    <div v-if="page" class="print-preview-footer">
      <p role="status" aria-live="polite" aria-atomic="true" data-preview-page>{{ pageLabel }}</p>
      <nav v-if="pageCount > 1" class="print-preview-navigation" :aria-label="copy.previewNavigation">
        <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="pageIndex === 0" :aria-label="copy.previousPage" @click="pageIndex--"><UIcon name="i-lucide-chevron-left" aria-hidden="true" /><span>{{ copy.previousPage }}</span></button>
        <select v-model="pageIndex" :aria-label="copy.choosePage">
          <option v-for="number in pageCount" :key="number" :value="number - 1">{{ t('pages.smartPrint.pageOf', { current: number, total: pageCount }) }}</option>
        </select>
        <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="pageIndex === pageCount - 1" :aria-label="copy.nextPage" @click="pageIndex++"><span>{{ copy.nextPage }}</span><UIcon name="i-lucide-chevron-right" aria-hidden="true" /></button>
      </nav>
    </div>
  </section>
</template>

<style scoped>
.print-preview { min-width: 0; padding: 20px; border: 1px solid var(--color-outline-variant); border-radius: 20px; background: var(--color-surface-container-low); }
.print-preview-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 18px; }
.print-preview-heading h2 { margin: 0; font-size: 16px; font-weight: 600; }
.print-preview-heading > span { color: var(--color-secondary); font-size: 11px; font-variant-numeric: tabular-nums; }
.print-preview-stage { width: 100%; min-width: 0; }
.print-preview-paper { display: block; width: 100%; height: auto; background: white; outline: 1px solid rgb(15 23 42 / 10%); box-shadow: 0 4px 20px rgb(15 23 42 / 9%); }
.print-preview-paper image { pointer-events: none; }
.print-preview-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; min-height: 300px; padding: 24px; text-align: center; }
.print-preview-empty > .iconify { width: 32px; height: 32px; color: var(--color-secondary); }
.print-preview-footer { margin-top: 20px; text-align: center; }
.print-preview-footer > p { font-variant-numeric: tabular-nums; }
.print-preview-navigation { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr); align-items: center; gap: 6px; margin-top: 10px; }
.print-preview-navigation button { min-width: 0; padding-inline: 6px; font-size: 12px; }
.print-preview-navigation button > span { overflow-wrap: anywhere; }
.print-preview-navigation select { min-width: 0; width: 100%; min-height: 44px; padding: 6px; border: 1px solid var(--color-outline-variant); border-radius: 9px; background: white; color: var(--color-on-surface); font: inherit; font-size: 12px; }
.print-preview-navigation :focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
@media (max-width: 639px) { .print-preview { padding: 16px; }.print-preview-empty { min-height: 240px; } }
@media (max-width: 359px) { .print-preview-navigation { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }.print-preview-navigation select { grid-column: 1 / -1; grid-row: 1; } }
</style>
