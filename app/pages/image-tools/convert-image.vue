<script setup lang="ts">
import type { PreviewImage } from '~/components/image/types'
import TransformToolLayout, { type TransformStatus } from '~/components/tools/TransformToolLayout.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { formatImageBytes, imageCompressionError, readCompressionImageMetadata } from '~/processing/image-compression/image'
import type { CompressionImageMetadata } from '~/processing/image-compression/types'

definePageMeta({ layout: 'default' })
const { t } = useI18n()
const tool = useLocalizedTool('convert-image')
const category = useCategoryCopy('image-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
const userMessage = useUserMessage()

const file = shallowRef<File | null>(null)
const metadata = shallowRef<CompressionImageMetadata | null>(null)
const previewUrl = ref('')
const previewOpen = ref(false)
const outputFormat = ref<'jpeg' | 'png' | 'webp'>('webp')
const state = ref<'idle' | 'selected' | 'error'>('idle')
const reading = ref(false)
const error = ref('')
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const { result, outputUrl, outputMeta, outputPreviewOpen, outputPreviewItems, processing, outputError, outputNotice, runTransform, cancelTransform, resetOutput, openOutputPreview, downloadImage } = useImageTransformOutput()
const localizedOutputItems = computed(() => outputPreviewItems.value.map(item => ({ ...item, alt: t('common.processedImage') })))
let controller: AbortController | undefined
let generation = 0

const transformStatus = computed<TransformStatus>(() => processing.value ? 'processing' : result.value ? 'success' : metadata.value ? 'ready' : 'idle')
const formatLabel = computed(() => ({ 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' })[metadata.value?.mimeType ?? 'image/jpeg'])
const previewItems = computed<PreviewImage[]>(() => previewUrl.value && file.value && metadata.value ? [{
  id: previewUrl.value,
  src: previewUrl.value,
  alt: t('common.originalPreview', { name: file.value.name }),
  label: file.value.name,
  meta: `${formatLabel.value} · ${metadata.value.width} × ${metadata.value.height} · ${formatImageBytes(file.value.size)}`,
}] : [])

watch(() => metadata.value ? file.value : null, (original, _previous, onCleanup) => {
  if (!original) return
  const url = URL.createObjectURL(original)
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
  previewOpen.value = false
  file.value = null
  metadata.value = null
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
    const info = await readCompressionImageMetadata(selected, current.signal)
    if (token !== generation || current.signal.aborted) return
    metadata.value = info
  }
  catch (cause) {
    if (token !== generation || current.signal.aborted) return
    error.value = imageCompressionError(cause, 'Unable to read this image.').message
    file.value = null
    metadata.value = null
    state.value = 'error'
  }
  finally {
    if (token === generation) {
      reading.value = false
      controller = undefined
    }
  }
}

function invalidSelection(selection: { code: 'type' | 'size' | 'count' }) {
  error.value = selection.code === 'count' ? 'Choose one image at a time.' : 'Unsupported image format. Choose a JPEG, PNG, or WebP.'
  state.value = 'error'
}

watch(outputFormat, () => {
  const changed = result.value || processing.value
  resetOutput()
  if (changed) outputNotice.value = 'Settings changed. Process again before downloading.'
}, { flush: 'sync' })

async function convertImage() {
  if (!file.value || !metadata.value || reading.value || processing.value) return
  await runTransform({ kind: 'convert', file: file.value, mimeType: `image/${outputFormat.value}` })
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
      :input-label="t('pages.compress.original')"
      :output-label="t('pages.convert.output')"
      :status="transformStatus"
      :animate-ready="state === 'selected' && !error"
      role="region"
      :aria-label="t('pages.convert.workspace')"
    >
      <template #input>
        <div v-if="!file" ref="pickerArea" class="tool-page-picker">
          <FilePicker
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            :primary-text="t('pages.convert.drop')"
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
          <div v-else class="tool-page-placeholder"><p>{{ t('common.readingImage') }}</p></div>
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
          <p v-if="metadata" class="tool-page-file-meta">{{ formatLabel }} <span aria-hidden="true">·</span> {{ metadata.width }} × {{ metadata.height }} <span aria-hidden="true">·</span> {{ formatImageBytes(file.size) }}</p>
        </template>
        <p v-else class="tool-page-file-meta">{{ t('pages.convert.formats') }}</p>
      </template>
      <template #output>
        <div class="tool-page-stage" :aria-busy="processing">
          <button v-if="outputUrl" type="button" class="tool-page-zoom" :aria-label="t('common.previewProcessed')" @click="openOutputPreview">
            <ImageLoader :src="outputUrl" :alt="t('common.processedImage')" fit="contain" />
          </button>
          <div v-else class="tool-page-placeholder">
            <UIcon name="i-lucide-image" class="tool-page-placeholder-icon" aria-hidden="true" />
            <p>{{ processing ? t('common.processingImage') : t('pages.convert.placeholder') }}</p>
          </div>
        </div>
      </template>
      <template #output-meta>
        <p class="tool-page-file-meta">{{ outputMeta ? userMessage(outputMeta) : t('pages.convert.waiting') }}</p>
      </template>
      <template #controls>
        <form :aria-label="t('pages.convert.settings')" @submit.prevent="convertImage">
          <div class="tool-page-control-bar">
            <fieldset :disabled="!metadata || reading || processing" class="tool-page-settings">
              <legend class="sr-only">{{ t('pages.convert.legend') }}</legend>
              <div class="tool-page-format">
                <span class="tool-page-format-label">{{ t('pages.convert.legend') }}</span>
                <div class="tool-page-segments">
                  <label class="tool-page-segment">
                    <input v-model="outputFormat" type="radio" name="convert-output-format" value="jpeg">
                    <span>JPG</span>
                  </label>
                  <label class="tool-page-segment">
                    <input v-model="outputFormat" type="radio" name="convert-output-format" value="png">
                    <span>PNG</span>
                  </label>
                  <label class="tool-page-segment">
                    <input v-model="outputFormat" type="radio" name="convert-output-format" value="webp">
                    <span>WebP</span>
                  </label>
                </div>
              </div>
            </fieldset>
            <div class="tool-page-actions">
              <button type="submit" class="tool-page-button tool-page-button-primary" :disabled="!metadata || reading || processing">
                <UIcon name="i-lucide-arrow-right-left" aria-hidden="true" />{{ processing ? t('common.processing') : t('pages.convert.action') }}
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

    <ToolsFacts id="convert-image" />
    <ToolsGuide id="convert-image" />
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems" />
    <ImagePreviewer v-model:open="outputPreviewOpen" :items="localizedOutputItems">
      <template #actions>
        <button type="button" class="tool-page-button tool-page-button-primary" @click.stop="downloadImage">{{ t('common.download') }}</button>
      </template>
    </ImagePreviewer>
  </TransformToolPage>
</template>
