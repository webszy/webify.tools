<script setup lang="ts">
import type { PreviewImage } from '~/components/image/types'
import TransformToolLayout, { type TransformStatus } from '~/components/tools/TransformToolLayout.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { formatImageBytes } from '~/processing/image-compression/image'
import { blackAndWhiteFilename } from '~/processing/black-and-white/image'

definePageMeta({ layout: 'default' })
const { t, messages, localePath } = useI18n()
const tool = useLocalizedTool('make-picture-black-and-white')
const copy = computed(() => messages.value.pages.blackWhite)
const content = computed(() => messages.value.tools['make-picture-black-and-white'].content)
const category = useCategoryCopy('image-tools')
const { localizedTools } = useLocalizedTools()
const related = computed(() => localizedTools.value.filter(item => ['compress-image', 'convert-image', 'resize-image'].includes(item.id)))
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })

const {
  file, metadata, result, mode, threshold, mimeType, originalUrl, previewUrl, reading, previewing,
  exporting, error, notice, webpSupported, maxBytes, select, invalid, reset, updatePreview, download, cancel,
} = useBlackAndWhite()
const view = ref<'before' | 'after'>('after')
const previewOpen = ref(false)
const previewIndex = ref(1)
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const thresholdId = useId()
const transformStatus = computed<TransformStatus>(() => previewing.value || exporting.value ? 'processing' : previewUrl.value ? 'success' : metadata.value ? 'ready' : 'idle')
const displayUrl = computed(() => view.value === 'before' ? originalUrl.value : previewUrl.value)
const outputFilename = computed(() => file.value ? blackAndWhiteFilename(file.value.name, mimeType.value) : '')
const previewItems = computed<PreviewImage[]>(() => [
  ...(originalUrl.value ? [{ id: 'before', src: originalUrl.value, label: file.value?.name, alt: copy.value.before }] : []),
  ...(previewUrl.value ? [{ id: 'after', src: previewUrl.value, label: outputFilename.value, alt: copy.value.after }] : []),
])

function openPreview(event: MouseEvent, index: number) {
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
  previewIndex.value = index
  previewOpen.value = true
}

async function replace() {
  previewOpen.value = false
  reset()
  view.value = 'after'
  await nextTick()
  pickerArea.value?.querySelector('button')?.focus({ preventScroll: true })
}

watch([mode, threshold, mimeType], () => {
  view.value = 'after'
  previewOpen.value = false
})
</script>

<template>
  <TransformToolPage
    :title="content.heading"
    :description="content.subtitle"
    :category-name="category.name"
    category-path="/image-tools"
  >
    <div class="bw-tool" :data-busy="reading || previewing || exporting">
      <div v-if="!file" ref="pickerArea" class="bw-entry">
        <FilePicker
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          :primary-text="copy.drop"
          :detail-text="copy.limits"
          :max-file-size="maxBytes"
          :local-only="true"
          :paste="true"
          @select="select"
          @invalid="invalid"
        />
      </div>
      <TransformToolLayout
        v-else
        :input-label="copy.before"
        :output-label="view === 'before' ? copy.before : copy.after"
        :status="transformStatus"
        role="region"
        :aria-label="copy.workspace"
      >
        <template #input>
          <div class="tool-page-stage" :aria-busy="reading">
            <button v-if="originalUrl" type="button" class="tool-page-zoom" :aria-label="t('common.previewOriginalNamed', { name: file.name })" @click="openPreview($event, 0)">
              <ImageLoader :src="originalUrl" :alt="copy.before" />
            </button>
            <div v-else class="tool-page-placeholder"><p>{{ t('common.readingImage') }}</p></div>
          </div>
        </template>
        <template #input-meta>
          <div class="tool-page-file-row">
            <h3 :title="file.name">{{ file.name }}</h3>
            <button type="button" class="tool-page-button tool-page-button-quiet tool-page-file-action" @click="replace">
              <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('common.replaceImage') }}
            </button>
          </div>
          <p v-if="metadata" class="tool-page-file-meta">{{ metadata.width }} × {{ metadata.height }} · {{ formatImageBytes(file.size) }}</p>
        </template>
        <template #output>
          <div class="tool-page-stage" :aria-busy="previewing">
            <button v-if="displayUrl" type="button" class="tool-page-zoom" :aria-label="view === 'before' ? t('common.previewOriginalNamed', { name: file.name }) : t('common.previewProcessed')" @click="openPreview($event, view === 'before' ? 0 : 1)">
              <ImageLoader :src="displayUrl" :alt="view === 'before' ? copy.before : copy.after" />
            </button>
            <div v-else class="tool-page-placeholder">
              <UIcon name="i-lucide-image" class="tool-page-placeholder-icon" aria-hidden="true" />
              <p>{{ previewing ? copy.updating : copy.placeholder }}</p>
            </div>
          </div>
        </template>
        <template #output-meta>
          <div class="bw-compare" role="group" :aria-label="copy.compare">
            <button type="button" class="tool-page-button tool-page-button-quiet" :aria-pressed="view === 'before'" :disabled="!originalUrl" @click="view = 'before'">{{ copy.before }}</button>
            <button type="button" class="tool-page-button tool-page-button-quiet" :aria-pressed="view === 'after'" :disabled="!previewUrl" @click="view = 'after'">{{ copy.after }}</button>
          </div>
          <p class="tool-page-file-meta">{{ copy.previewNote }}</p>
          <div v-if="result" class="bw-result">
            <p class="tool-page-file-meta" :title="outputFilename">{{ outputFilename }}</p>
            <p class="tool-page-file-meta">{{ result.width }} × {{ result.height }} · {{ formatImageBytes(result.blob.size) }}</p>
          </div>
        </template>
        <template #controls>
          <form :aria-label="copy.settings" @submit.prevent="download">
            <div class="tool-page-control-bar bw-controls">
              <fieldset :disabled="!metadata || reading || exporting" class="tool-page-settings bw-settings">
                <legend class="sr-only">{{ copy.settings }}</legend>
                <fieldset class="bw-field">
                  <legend class="tool-page-format-label">{{ copy.mode }}</legend>
                  <div class="tool-page-segments">
                    <label class="tool-page-segment"><input v-model="mode" type="radio" name="bw-mode" value="grayscale"><span>{{ copy.grayscale }}</span></label>
                    <label class="tool-page-segment"><input v-model="mode" type="radio" name="bw-mode" value="binary"><span>{{ copy.binary }}</span></label>
                  </div>
                </fieldset>
                <div v-if="mode === 'binary'" class="bw-threshold">
                  <label :for="thresholdId" class="tool-page-format-label">{{ copy.threshold }} <output :for="thresholdId">{{ threshold }}</output></label>
                  <input :id="thresholdId" v-model.number="threshold" type="range" min="0" max="255" step="1" :aria-describedby="`${thresholdId}-hint`">
                  <p :id="`${thresholdId}-hint`">{{ copy.thresholdHint }}</p>
                </div>
                <fieldset class="bw-field">
                  <legend class="tool-page-format-label">{{ copy.outputFormat }}</legend>
                  <div class="tool-page-segments">
                    <label class="tool-page-segment"><input v-model="mimeType" type="radio" name="bw-format" value="image/png"><span>PNG</span></label>
                    <label class="tool-page-segment"><input v-model="mimeType" type="radio" name="bw-format" value="image/jpeg"><span>JPG</span></label>
                    <label v-if="webpSupported" class="tool-page-segment"><input v-model="mimeType" type="radio" name="bw-format" value="image/webp"><span>WebP</span></label>
                  </div>
                </fieldset>
                <p>{{ mimeType === 'image/jpeg' ? copy.jpgNote : copy.pngNote }}</p>
              </fieldset>
              <div class="tool-page-actions">
                <button type="submit" class="tool-page-button tool-page-button-primary bw-download" :disabled="!previewUrl || reading || previewing || exporting">
                  <UIcon name="i-lucide-download" aria-hidden="true" />{{ exporting ? copy.exporting : t('common.download') }}
                </button>
                <button v-if="exporting" type="button" class="tool-page-button tool-page-button-quiet" @click="cancel">{{ t('common.cancel') }}</button>
                <button v-if="error && metadata && !exporting && !previewing" type="button" class="tool-page-button tool-page-button-quiet" @click="updatePreview">{{ copy.retry }}</button>
              </div>
            </div>
          </form>
        </template>
      </TransformToolLayout>
      <p v-if="reading || previewing || exporting || notice" class="tool-page-status" role="status" aria-live="polite">{{ exporting ? copy.exporting : reading ? t('common.readingImage') : previewing ? copy.updating : copy[notice as 'ready' | 'cancelled'] }}</p>
      <p v-if="error" class="tool-page-error" role="alert">{{ copy[error as 'invalid'] }}</p>
    </div>

    <section class="bw-content" :aria-label="content.introTitle">
      <h2>{{ content.introTitle }}</h2>
      <p>{{ content.introBody }}</p>
      <h2>{{ content.howTitle }}</h2>
      <ol><li v-for="(step, key) in content.steps" :key="key">{{ step }}</li></ol>
    </section>
    <ToolsFacts id="make-picture-black-and-white" />
    <section class="bw-content">
      <h2>{{ content.faqTitle }}</h2>
      <details v-for="(item, key) in content.faq" :key="key">
        <summary>{{ item.question }}</summary>
        <p>{{ item.answer }}</p>
      </details>
    </section>
    <section class="bw-content">
      <h2>{{ content.related }}</h2>
      <div class="bw-related">
        <NuxtLink v-for="item in related" :key="item.id" :to="localePath(item.url)">
          <UIcon :name="item.icon || 'i-lucide-image'" aria-hidden="true" />{{ item.name }}
        </NuxtLink>
      </div>
    </section>
    <ImagePreviewer v-model:open="previewOpen" v-model:index="previewIndex" :items="previewItems" />
  </TransformToolPage>
</template>

<style scoped>
.bw-entry { width: 100%; max-width: 960px; margin-inline: auto; }
.bw-entry :deep(.file-picker-well) { min-height: 320px; }
.bw-controls { align-items: center; }
.bw-settings { display: grid; gap: 18px; }
.bw-field { min-width: 0; margin: 0; padding: 0; border: 0; }
.bw-field legend { margin-bottom: 8px; }
.bw-threshold { display: grid; gap: 8px; }
.bw-threshold label { display: flex; justify-content: space-between; gap: 12px; }
.bw-threshold output { font-variant-numeric: tabular-nums; }
.bw-threshold input { width: 100%; min-height: 32px; margin: 0; accent-color: var(--color-primary-container); }
.bw-compare { display: flex; flex-wrap: wrap; gap: 4px; }
.bw-compare [aria-pressed='true'] { background: var(--color-surface-container-low); color: var(--color-on-surface); }
.bw-result { margin-top: 8px; }
.bw-result p { overflow-wrap: anywhere; }
.bw-content { margin-top: 40px; min-width: 0; }
.bw-content h2 { margin: 24px 0 12px; font-size: 20px; font-weight: 600; line-height: 1.4; }
.bw-content ol { display: grid; gap: 10px; margin: 0; padding-left: 24px; color: var(--color-secondary); font-size: 13px; line-height: 1.7; }
.bw-content details { padding: 16px 0; border-bottom: 1px solid var(--color-outline-variant); }
.bw-content summary { cursor: pointer; font-size: 14px; font-weight: 500; line-height: 1.6; }
.bw-content details p { margin-top: 10px; }
.bw-related { display: flex; flex-wrap: wrap; gap: 12px; }
.bw-related a { display: inline-flex; align-items: center; gap: 8px; max-width: 100%; padding: 12px 16px; border: 1px solid var(--color-outline-variant); border-radius: 12px; font-size: 13px; overflow-wrap: anywhere; }
.bw-related .iconify { flex: 0 0 16px; }
@media (max-width: 767px) {
  .bw-controls { align-items: stretch; }
}
</style>
