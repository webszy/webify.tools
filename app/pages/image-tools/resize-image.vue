<script setup lang="ts">
import { positiveInteger, proportionalDimension } from '~/processing/image-transform/dimensions'
import type { PreviewImage } from '~/components/image/types'
import TransformToolLayout, { type TransformStatus } from '~/components/tools/TransformToolLayout.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { formatImageBytes, imageCompressionError, readCompressionImageMetadata } from '~/processing/image-compression/image'
import type { CompressionImageMetadata } from '~/processing/image-compression/types'

definePageMeta({ layout: 'default' })
const { t } = useI18n()
const tool = useLocalizedTool('resize-image')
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
const widthInput = ref('')
const heightInput = ref('')
const committedWidth = ref('')
const committedHeight = ref('')
const lockRatio = ref(true)
const ratio = ref(1)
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
const dimensionError = computed(() => {
  if (!metadata.value) return ''
  const widthOk = positiveInteger(widthInput.value) != null
  const heightOk = positiveInteger(heightInput.value) != null
  if (!widthOk && !heightOk) return 'Width and height must be positive whole numbers.'
  if (!widthOk) return 'Width must be a positive whole number.'
  if (!heightOk) return 'Height must be a positive whole number.'
  return ''
})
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

function heightForWidth(width: number) {
  return proportionalDimension(width, 1 / ratio.value)
}

function widthForHeight(height: number) {
  return proportionalDimension(height, ratio.value)
}

function inputValue(event: Event) {
  return event.target instanceof HTMLInputElement ? event.target.value : ''
}

function onWidthInput(event: Event) {
  const sanitized = inputValue(event)
  widthInput.value = sanitized
  const width = positiveInteger(sanitized)
  if (!lockRatio.value || width == null) return
  const height = heightForWidth(width)
  if (height == null) return
  heightInput.value = String(height)
  committedHeight.value = heightInput.value
}

function onHeightInput(event: Event) {
  const sanitized = inputValue(event)
  heightInput.value = sanitized
  const height = positiveInteger(sanitized)
  if (!lockRatio.value || height == null) return
  const width = widthForHeight(height)
  if (width == null) return
  widthInput.value = String(width)
  committedWidth.value = widthInput.value
}

function commitWidth() {
  const width = positiveInteger(widthInput.value)
  if (width == null) {
    widthInput.value = committedWidth.value
    return
  }
  committedWidth.value = String(width)
  widthInput.value = committedWidth.value
  if (!lockRatio.value) return
  const height = heightForWidth(width)
  if (height == null) return
  heightInput.value = String(height)
  committedHeight.value = heightInput.value
}

function commitHeight() {
  const height = positiveInteger(heightInput.value)
  if (height == null) {
    heightInput.value = committedHeight.value
    return
  }
  committedHeight.value = String(height)
  heightInput.value = committedHeight.value
  if (!lockRatio.value) return
  const width = widthForHeight(height)
  if (width == null) return
  widthInput.value = String(width)
  committedWidth.value = widthInput.value
}

function onLockChange() {
  if (!lockRatio.value) return
  const width = positiveInteger(widthInput.value)
  const height = positiveInteger(heightInput.value)
  if (width && height) ratio.value = width / height
}

function applyDimensions(info: CompressionImageMetadata) {
  const width = String(info.width)
  const height = String(info.height)
  widthInput.value = width
  heightInput.value = height
  committedWidth.value = width
  committedHeight.value = height
  lockRatio.value = true
  if (info.height > 0) ratio.value = info.width / info.height
}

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
  widthInput.value = ''
  heightInput.value = ''
  committedWidth.value = ''
  committedHeight.value = ''
  lockRatio.value = true
  ratio.value = 1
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
    applyDimensions(info)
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

watch([() => positiveInteger(widthInput.value), () => positiveInteger(heightInput.value)], () => {
  if (!result.value && !processing.value && !outputError.value) return
  const changed = result.value || processing.value
  resetOutput()
  if (changed) outputNotice.value = 'Settings changed. Process again before downloading.'
}, { flush: 'sync' })

async function resizeImage() {
  if (!file.value || !metadata.value || reading.value || processing.value || dimensionError.value) return
  await runTransform({ kind: 'resize', file: file.value, width: positiveInteger(widthInput.value)!, height: positiveInteger(heightInput.value)! })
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
      :output-label="t('pages.resize.output')"
      :status="transformStatus"
      :animate-ready="state === 'selected' && !error"
      role="region"
      :aria-label="t('pages.resize.workspace')"
    >
      <template #input>
        <div v-if="!file" ref="pickerArea" class="tool-page-picker">
          <FilePicker
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            :primary-text="t('pages.resize.drop')"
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
        <p v-else class="tool-page-file-meta">{{ t('pages.resize.formats') }}</p>
      </template>
      <template #output>
        <div class="tool-page-stage" :aria-busy="processing">
          <button v-if="outputUrl" type="button" class="tool-page-zoom" :aria-label="t('common.previewProcessed')" @click="openOutputPreview">
            <ImageLoader :src="outputUrl" :alt="t('common.processedImage')" fit="contain" />
          </button>
          <div v-else class="tool-page-placeholder">
            <UIcon name="i-lucide-image" class="tool-page-placeholder-icon" aria-hidden="true" />
            <p>{{ processing ? t('common.processingImage') : t('pages.resize.placeholder') }}</p>
          </div>
        </div>
      </template>
      <template #output-meta>
        <p class="tool-page-file-meta">{{ outputMeta ? userMessage(outputMeta) : t('pages.resize.waiting') }}</p>
      </template>
      <template #controls>
        <form :aria-label="t('pages.resize.settings')" @submit.prevent="resizeImage">
          <div class="tool-page-control-bar">
            <fieldset :disabled="!metadata || reading || processing" class="tool-page-settings">
              <legend class="sr-only">{{ t('pages.resize.dimensions') }}</legend>
              <div class="tool-page-dimensions">
                <label class="tool-page-dimension" for="resize-width">{{ t('pages.resize.width') }}
                  <input
                    id="resize-width"
                    :value="widthInput"
                    type="number"
                    inputmode="numeric"
                    min="1"
                    step="1"
                    autocomplete="off"
                    :aria-invalid="Boolean(metadata && positiveInteger(widthInput) == null)"
                    aria-describedby="resize-ratio-note"
                    @input="onWidthInput"
                    @blur="commitWidth"
                  >
                </label>
                <label class="tool-page-dimension" for="resize-height">{{ t('pages.resize.height') }}
                  <input
                    id="resize-height"
                    :value="heightInput"
                    type="number"
                    inputmode="numeric"
                    min="1"
                    step="1"
                    autocomplete="off"
                    :aria-invalid="Boolean(metadata && positiveInteger(heightInput) == null)"
                    aria-describedby="resize-ratio-note"
                    @input="onHeightInput"
                    @blur="commitHeight"
                  >
                </label>
                <label class="tool-page-lock">
                  <input v-model="lockRatio" type="checkbox" @change="onLockChange">
                  {{ t('pages.resize.lock') }}
                </label>
              </div>
              <span id="resize-ratio-note" class="sr-only">{{ lockRatio ? t('pages.resize.locked') : t('pages.resize.unlocked') }}</span>
            </fieldset>
            <div class="tool-page-actions">
              <button type="submit" class="tool-page-button tool-page-button-primary" :disabled="!metadata || reading || processing || Boolean(dimensionError)">
                <UIcon name="i-lucide-ratio" aria-hidden="true" />{{ processing ? t('common.processing') : t('pages.resize.action') }}
              </button>
              <button v-if="processing" type="button" class="tool-page-button tool-page-button-quiet" @click="cancelTransform">{{ t('common.cancel') }}</button>
              <button v-if="result" type="button" class="tool-page-button tool-page-button-quiet" @click="downloadImage">
                <UIcon name="i-lucide-download" aria-hidden="true" />{{ t('common.download') }}
              </button>
            </div>
          </div>
        </form>
        <p v-if="dimensionError" class="tool-page-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(dimensionError) }}</p>
        <p v-if="outputNotice" class="tool-page-status" role="status" aria-live="polite">{{ userMessage(outputNotice) }}</p>
        <p v-if="outputError" class="tool-page-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(outputError) }}</p>
        <p v-if="error" class="tool-page-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error) }}</p>
      </template>
    </TransformToolLayout>

    <ToolsFacts id="resize-image" />
    <ToolsGuide id="resize-image" />
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems" />
    <ImagePreviewer v-model:open="outputPreviewOpen" :items="localizedOutputItems">
      <template #actions>
        <button type="button" class="tool-page-button tool-page-button-primary" @click.stop="downloadImage">{{ t('common.download') }}</button>
      </template>
    </ImagePreviewer>
  </TransformToolPage>
</template>
