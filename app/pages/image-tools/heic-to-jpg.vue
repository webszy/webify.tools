<script setup lang="ts">
import type { PreviewImage } from '~/components/image/types'
import TransformToolLayout, { type TransformStatus } from '~/components/tools/TransformToolLayout.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { formatImageBytes, imageCompressionError } from '~/processing/image-compression/image'
import { ImageTransformProcessor } from '~/processing/image-transform/processor'

definePageMeta({ layout: 'default' })
useSeoMeta({
  title: 'HEIC to JPG | Webify.tools',
  description: 'Convert HEIC images to JPG directly in your browser.',
})
const config = useRuntimeConfig()
useHead({ titleTemplate: '%s', link: [{ rel: 'canonical', href: new URL('/en/image-tools/heic-to-jpg', config.public.siteUrl).href }] })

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
  alt: `Original preview of ${file.value.name}`,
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
    title="HEIC to JPG"
    description="Convert HEIC images to JPG directly in your browser."
    category-name="Image Tools"
    category-path="/image-tools"
  >
    <TransformToolLayout
      input-label="HEIC"
      output-label="JPG"
      :status="transformStatus"
      :animate-ready="state === 'selected' && !error"
      role="region"
      aria-label="HEIC to JPG workspace"
    >
      <template #input>
        <div v-if="!file" ref="pickerArea" class="tool-page-picker">
          <FilePicker
            accept="image/heic,image/heif,image/heic-sequence,image/heif-sequence,.heic,.heif"
            primary-text="Drop your HEIC image here"
            :multiple="false"
            :local-only="true"
            :paste="true"
            @select="selectImage"
            @invalid="invalidSelection"
          />
        </div>
        <div v-else class="tool-page-stage" :aria-busy="reading">
          <button v-if="previewUrl" type="button" class="tool-page-zoom" :aria-label="'Preview original image: ' + file.name" @click="openPreview">
            <ImageLoader :src="previewUrl" :alt="'Original preview of ' + file.name" fit="contain" />
          </button>
          <div v-else-if="reading" class="tool-page-placeholder"><p>Preparing HEIC preview…</p></div>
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
              <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />Replace image
            </button>
          </div>
          <p class="tool-page-file-meta">
            {{ sourceLabel }}
            <template v-if="previewSize"><span aria-hidden="true">·</span> {{ previewSize.width }} × {{ previewSize.height }}</template>
            <span aria-hidden="true">·</span> {{ formatImageBytes(file.size) }}
          </p>
        </template>
        <p v-else class="tool-page-file-meta">HEIC and HEIF</p>
      </template>
      <template #output>
        <div class="tool-page-stage" :aria-busy="processing">
          <button v-if="outputUrl" type="button" class="tool-page-zoom" aria-label="Preview processed image" @click="openOutputPreview">
            <ImageLoader :src="outputUrl" alt="Processed image" fit="contain" />
          </button>
          <div v-else class="tool-page-placeholder">
            <UIcon name="i-lucide-image" class="tool-page-placeholder-icon" aria-hidden="true" />
            <p>{{ processing ? 'Processing image…' : 'JPG image will appear here' }}</p>
          </div>
        </div>
      </template>
      <template #output-meta>
        <p class="tool-page-file-meta">{{ outputMeta || 'Waiting to convert' }}</p>
      </template>
      <template #controls>
        <form aria-label="HEIC conversion settings" @submit.prevent="convertImage">
          <div class="tool-page-control-bar">
            <fieldset :disabled="!file || reading || processing" class="tool-page-settings">
              <legend class="sr-only">Output format</legend>
              <div class="tool-page-note">
                <strong>Convert to JPG</strong>
                <p>Output <span aria-hidden="true">·</span> JPG</p>
              </div>
            </fieldset>
            <div class="tool-page-actions">
              <button type="submit" class="tool-page-button tool-page-button-primary" :disabled="!file || reading || processing">
                <UIcon name="i-lucide-arrow-right-left" aria-hidden="true" />{{ processing ? 'Processing…' : 'Convert to JPG' }}
              </button>
              <button v-if="processing" type="button" class="tool-page-button tool-page-button-quiet" @click="cancelTransform">Cancel</button>
              <button v-if="result" type="button" class="tool-page-button tool-page-button-quiet" @click="downloadImage">
                <UIcon name="i-lucide-download" aria-hidden="true" />Download
              </button>
            </div>
          </div>
        </form>
        <p v-if="outputNotice" class="tool-page-status" role="status" aria-live="polite">{{ outputNotice }}</p>
        <p v-if="outputError" class="tool-page-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ outputError }}</p>
        <p v-if="error" class="tool-page-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ error }}</p>
      </template>
    </TransformToolLayout>
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems" />
    <ImagePreviewer v-model:open="outputPreviewOpen" :items="outputPreviewItems">
      <template #actions>
        <button type="button" class="tool-page-button tool-page-button-primary" @click.stop="downloadImage">Download</button>
      </template>
    </ImagePreviewer>
  </TransformToolPage>
</template>
