<script setup lang="ts">
import type { PreviewImage } from '~/components/image/types'
import TransformToolLayout, { type TransformStatus } from '~/components/tools/TransformToolLayout.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { formatImageBytes, imageCompressionError, readCompressionImageMetadata } from '~/processing/image-compression/image'
import type { CompressionImageMetadata } from '~/processing/image-compression/types'

definePageMeta({ layout: 'default' })
useSeoMeta({
  title: 'Remove Image Metadata | Webify.tools',
  description: 'Remove metadata from images directly in your browser.',
})
const config = useRuntimeConfig()
useHead({ titleTemplate: '%s', link: [{ rel: 'canonical', href: new URL('/en/privacy-tools/remove-metadata', config.public.siteUrl).href }] })

const file = shallowRef<File | null>(null)
const metadata = shallowRef<CompressionImageMetadata | null>(null)
const previewUrl = ref('')
const previewOpen = ref(false)
const state = ref<'idle' | 'selected' | 'error'>('idle')
const reading = ref(false)
const error = ref('')
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const { result, outputUrl, outputMeta, outputPreviewOpen, outputPreviewItems, processing, outputError, outputNotice, runTransform, cancelTransform, resetOutput, openOutputPreview, downloadImage } = useImageTransformOutput()
let controller: AbortController | undefined
let generation = 0

const transformStatus = computed<TransformStatus>(() => processing.value ? 'processing' : result.value ? 'success' : metadata.value ? 'ready' : 'idle')
const formatLabel = computed(() => ({ 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' })[metadata.value?.mimeType ?? 'image/jpeg'])
const previewItems = computed<PreviewImage[]>(() => previewUrl.value && file.value && metadata.value ? [{
  id: previewUrl.value,
  src: previewUrl.value,
  alt: `Original preview of ${file.value.name}`,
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


async function cleanImage() {
  if (!file.value || !metadata.value || reading.value || processing.value) return
  await runTransform({ kind: 'metadata', file: file.value })
}

onBeforeUnmount(reset)
</script>

<template>
  <TransformToolPage
    title="Remove Metadata"
    description="Remove metadata from images directly in your browser."
    category-name="Privacy Tools"
    category-path="/privacy-tools"
  >
    <TransformToolLayout
      input-label="Original"
      output-label="Cleaned"
      :status="transformStatus"
      :animate-ready="state === 'selected' && !error"
      role="region"
      aria-label="Metadata removal workspace"
    >
      <template #input>
        <div v-if="!file" ref="pickerArea" class="tool-page-picker">
          <FilePicker
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            primary-text="Drop your image here"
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
          <div v-else class="tool-page-placeholder"><p>Reading image…</p></div>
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
          <p v-if="metadata" class="tool-page-file-meta">{{ formatLabel }} <span aria-hidden="true">·</span> {{ metadata.width }} × {{ metadata.height }} <span aria-hidden="true">·</span> {{ formatImageBytes(file.size) }}</p>
        </template>
        <p v-else class="tool-page-file-meta">JPEG, PNG, and WebP</p>
      </template>
      <template #output>
        <div class="tool-page-stage" :aria-busy="processing">
          <button v-if="outputUrl" type="button" class="tool-page-zoom" aria-label="Preview processed image" @click="openOutputPreview">
            <ImageLoader :src="outputUrl" alt="Processed image" fit="contain" />
          </button>
          <div v-else class="tool-page-placeholder">
            <UIcon name="i-lucide-image" class="tool-page-placeholder-icon" aria-hidden="true" />
            <p>{{ processing ? 'Processing image…' : 'Clean image will appear here' }}</p>
          </div>
        </div>
      </template>
      <template #output-meta>
        <p class="tool-page-file-meta">{{ outputMeta || 'Waiting to clean' }}</p>
      </template>
      <template #controls>
        <form aria-label="Metadata removal settings" @submit.prevent="cleanImage">
          <div class="tool-page-control-bar">
            <fieldset :disabled="!metadata || reading || processing" class="tool-page-settings">
              <legend class="sr-only">Metadata removal</legend>
              <div class="tool-page-note">
                <strong><UIcon name="i-lucide-shield-check" aria-hidden="true" />Remove image metadata</strong>
                <p>Removes nonessential metadata while keeping the image itself.</p>
                <p>Preserves color profiles and image orientation.</p>
              </div>
            </fieldset>
            <div class="tool-page-actions">
              <button type="submit" class="tool-page-button tool-page-button-primary" :disabled="!metadata || reading || processing">
                <UIcon name="i-lucide-shield-check" aria-hidden="true" />{{ processing ? 'Processing…' : 'Remove metadata' }}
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
