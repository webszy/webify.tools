<script setup lang="ts">
import type { PreviewImage } from '~/components/image/types'
import ToolStory from '~/components/tools/ToolStory.vue'
import TransformToolLayout, { type TransformStatus } from '~/components/tools/TransformToolLayout.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { formatImageBytes, imageCompressionError } from '~/processing/image-compression/image'
import { ImageTransformProcessor } from '~/processing/image-transform/processor'

definePageMeta({ layout: 'default' })
const { t } = useI18n()
const tool = useLocalizedTool('heic-to-jpg')
const category = useCategoryCopy('image-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
const userMessage = useUserMessage()

const file = shallowRef<File | null>(null)
const previewSize = shallowRef<{ width: number, height: number } | null>(null)
const previewBlob = shallowRef<Blob | null>(null)
const previewUrl = ref('')
const previewOpen = ref(false)
const state = ref<'idle' | 'selected' | 'error'>('idle')
const reading = ref(false)
const error = ref('')
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const { result, outputUrl, outputMeta, outputPreviewOpen, outputPreviewItems, processing, outputError, outputNotice, runTransform, cancelTransform, resetOutput, openOutputPreview, downloadImage } = useImageTransformOutput()
const localizedOutputItems = computed(() => outputPreviewItems.value.map(item => ({ ...item, alt: t('common.processedImage') })))
const previewProcessor = new ImageTransformProcessor()
let controller: AbortController | undefined
let generation = 0

const transformStatus = computed<TransformStatus>(() => processing.value ? 'processing' : result.value ? 'success' : state.value === 'selected' && file.value ? 'ready' : 'idle')
const sourceLabel = computed(() => {
  const type = file.value?.type.toLowerCase() ?? ''
  const name = file.value?.name.toLowerCase() ?? ''
  return type.includes('heif') || name.endsWith('.heif') || name.endsWith('.heifs') ? 'HEIF' : 'HEIC'
})
const previewItems = computed<PreviewImage[]>(() => previewUrl.value && file.value && previewSize.value ? [{
  id: previewUrl.value,
  src: previewUrl.value,
  alt: t('common.originalPreview', { name: file.value.name }),
  label: file.value.name,
  meta: `${sourceLabel.value} · ${previewSize.value.width} × ${previewSize.value.height} · ${formatImageBytes(file.value.size)}`,
}] : [])

watch(previewBlob, (preview, _previous, onCleanup) => {
  if (!preview) return
  const url = URL.createObjectURL(preview)
  previewUrl.value = url
  onCleanup(() => {
    previewOpen.value = false
    previewUrl.value = ''
    URL.revokeObjectURL(url)
  })
}, { flush: 'sync' })

function openPreview(event: MouseEvent) {
  if (!previewUrl.value) return
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
  previewOpen.value = true
}

function reset() {
  resetOutput()
  generation++
  controller?.abort()
  controller = undefined
  previewProcessor.dispose()
  previewOpen.value = false
  file.value = null
  previewSize.value = null
  previewBlob.value = null
  reading.value = false
  error.value = ''
  state.value = 'idle'
}

async function replaceImage() {
  reset()
  await nextTick()
  pickerArea.value?.querySelector('button')?.focus({ preventScroll: true })
}

async function selectImage(files: File[]) {
  const selected = files[0]
  if (!selected) return
  reset()
  const token = generation
  const current = new AbortController()
  controller = current
  file.value = selected
  reading.value = true
  state.value = 'selected'
  try {
    // The original HEIC stays selected; only this display source is encoded as PNG.
    const preview = await previewProcessor.process({ kind: 'heic', file: selected, mimeType: 'image/png' }, { signal: current.signal })
    if (token !== generation || current.signal.aborted) return
    previewSize.value = { width: preview.width, height: preview.height }
    previewBlob.value = preview.blob
  }
  catch (cause) {
    if (token !== generation || current.signal.aborted) return
    error.value = imageCompressionError(cause, 'Unable to prepare a preview of this HEIC image.').message
    state.value = 'error'
  }
  finally {
    if (token === generation) {
      previewProcessor.dispose()
      reading.value = false
      controller = undefined
    }
  }
}

function invalidSelection(selection: { code: 'type' | 'size' | 'count' }) {
  error.value = selection.code === 'count' ? 'Choose one image at a time.' : 'Unsupported image format. Choose a HEIC or HEIF image.'
  state.value = 'error'
}


async function convertImage() {
  if (!file.value || reading.value || processing.value) return
  await runTransform({ kind: 'heic', file: file.value, mimeType: 'image/jpeg' })
}

onBeforeUnmount(reset)
</script>

<template>
  <TransformToolPage
    :title="tool.name"
    :description="tool.description"
    :category-name="category.name"
    category-path="/image-tools"
  >
    <TransformToolLayout
      input-label="HEIC"
      output-label="JPG"
      :status="transformStatus"
      :animate-ready="state === 'selected' && !error"
      role="region"
      :aria-label="t('pages.heic.workspace')"
    >
      <template #input>
        <div v-if="!file" ref="pickerArea" class="tool-page-picker">
          <FilePicker
            accept="image/heic,image/heif,image/heic-sequence,image/heif-sequence,.heic,.heif"
            :primary-text="t('pages.heic.drop')"
            :multiple="false"
            :local-only="true"
            :paste="true"
            @select="selectImage"
            @invalid="invalidSelection"
          />
        </div>
        <div v-else class="tool-page-stage" :aria-busy="reading">
          <button v-if="previewUrl" type="button" class="tool-page-zoom" :aria-label="t('common.previewOriginalNamed', { name: file.name })" @click="openPreview">
            <ImageLoader :src="previewUrl" :alt="t('common.originalPreview', { name: file.name })" fit="contain" />
          </button>
          <div v-else-if="reading" class="tool-page-placeholder"><p>{{ t('pages.heic.preparing') }}</p></div>
          <div v-else class="tool-page-file-mark">
            <UIcon name="i-lucide-file-image" aria-hidden="true" />
            <p>{{ sourceLabel }}</p>
          </div>
        </div>
      </template>
      <template #input-meta>
        <template v-if="file">
          <div class="tool-page-file-row">
            <h3 :title="file.name">{{ file.name }}</h3>
            <button type="button" class="tool-page-button tool-page-button-quiet tool-page-file-action" @click="replaceImage">
              <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('common.replaceImage') }}
            </button>
          </div>
          <p class="tool-page-file-meta">
            {{ sourceLabel }}
            <template v-if="previewSize"><span aria-hidden="true">·</span> {{ previewSize.width }} × {{ previewSize.height }}</template>
            <span aria-hidden="true">·</span> {{ formatImageBytes(file.size) }}
          </p>
        </template>
        <p v-else class="tool-page-file-meta">{{ t('pages.heic.formats') }}</p>
      </template>
      <template #output>
        <div class="tool-page-stage" :aria-busy="processing">
          <button v-if="outputUrl" type="button" class="tool-page-zoom" :aria-label="t('common.previewProcessed')" @click="openOutputPreview">
            <ImageLoader :src="outputUrl" :alt="t('common.processedImage')" fit="contain" />
          </button>
          <div v-else class="tool-page-placeholder">
            <UIcon name="i-lucide-image" class="tool-page-placeholder-icon" aria-hidden="true" />
            <p>{{ processing ? t('common.processingImage') : t('pages.heic.placeholder') }}</p>
          </div>
        </div>
      </template>
      <template #output-meta>
        <p class="tool-page-file-meta">{{ outputMeta ? userMessage(outputMeta) : t('pages.heic.waiting') }}</p>
      </template>
      <template #controls>
        <form :aria-label="t('pages.heic.settings')" @submit.prevent="convertImage">
          <div class="tool-page-control-bar">
            <fieldset :disabled="!file || reading || processing" class="tool-page-settings">
              <legend class="sr-only">{{ t('pages.heic.legend') }}</legend>
              <div class="tool-page-note">
                <strong>{{ t('pages.heic.title') }}</strong>
                <p>{{ t('pages.heic.output') }}</p>
              </div>
            </fieldset>
            <div class="tool-page-actions">
              <button type="submit" class="tool-page-button tool-page-button-primary" :disabled="!file || reading || processing">
                <UIcon name="i-lucide-arrow-right-left" aria-hidden="true" />{{ processing ? t('common.processing') : t('pages.heic.action') }}
              </button>
              <button v-if="processing" type="button" class="tool-page-button tool-page-button-quiet" @click="cancelTransform">{{ t('common.cancel') }}</button>
              <button v-if="result" type="button" class="tool-page-button tool-page-button-quiet" @click="downloadImage">
                <UIcon name="i-lucide-download" aria-hidden="true" />{{ t('common.download') }}
              </button>
            </div>
          </div>
        </form>
        <p v-if="outputNotice" class="tool-page-status" role="status" aria-live="polite">{{ userMessage(outputNotice) }}</p>
        <p v-if="outputError" class="tool-page-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(outputError) }}</p>
        <p v-if="error" class="tool-page-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error) }}</p>
      </template>
    </TransformToolLayout>

    <ToolStory class="heic-story" :story="tool.story" />
    <ToolsFacts id="heic-to-jpg" />
    <ToolsGuide id="heic-to-jpg" />
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems" />
    <ImagePreviewer v-model:open="outputPreviewOpen" :items="localizedOutputItems">
      <template #actions>
        <button type="button" class="tool-page-button tool-page-button-primary" @click.stop="downloadImage">{{ t('common.download') }}</button>
      </template>
    </ImagePreviewer>
  </TransformToolPage>
</template>

<style scoped>
/* Restore the story typography inside TransformToolPage's paragraph styles. */
.heic-story :deep(.tool-story-body p) {
  color: light-dark(var(--color-on-surface-variant), var(--color-secondary-fixed));
  font-size: var(--text-body-lg);
  line-height: 1.7;
}
</style>
