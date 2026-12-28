<script setup lang="ts">
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import type { PreviewImage } from '~/components/image/types'
import ToolStory from '~/components/tools/ToolStory.vue'
import TransformToolLayout, { type TransformStatus } from '~/components/tools/TransformToolLayout.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { formatImageBytes, imageCompressionError } from '~/processing/image-compression/image'
import { heifAccept, heifContainerType, transformEncoderQuality } from '~/processing/image-transform/constraints'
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

const { mode, isAgentMode } = useAgentMode()
const mounted = ref(false)
const inputRevision = ref(0)
const inputType = ref<ReturnType<typeof heifContainerType>>()
const inputError = ref<AgentErrorCode>()
const execution = shallowRef<{ id: number, revision: number, size: { width: number, height: number } | null }>()
const cancelled = ref(false)
const file = shallowRef<File | null>(null)
const previewSize = shallowRef<{ width: number, height: number } | null>(null)
const previewBlob = shallowRef<Blob | null>(null)
const previewUrl = ref('')
const previewOpen = ref(false)
const state = ref<'idle' | 'selected' | 'error'>('idle')
const reading = ref(false)
const error = ref('')
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const { result, outputUrl, outputMeta, outputPreviewOpen, outputPreviewItems, processing, outputError, outputNotice, runTransform, cancelTransform, resetOutput, openOutputPreview, downloadImage: saveResult } = useImageTransformOutput()
const localizedOutputItems = computed(() => outputPreviewItems.value.map(item => ({ ...item, alt: t('common.processedImage') })))
const previewProcessor = new ImageTransformProcessor()
let controller: AbortController | undefined

const current = computed(() => {
  const task = execution.value
  const image = result.value
  if (!image || !task || cancelled.value || processing.value || !file.value || task.revision !== inputRevision.value) return false
  if (image.mimeType !== 'image/jpeg' || image.blob.type !== image.mimeType || image.blob.size === 0) return false
  // The ordinary page supports a manual retry even when the source preview failed.
  return task.size ? image.width === task.size.width && image.height === task.size.height : !isAgentMode.value
})
const agentError = computed<AgentErrorCode | undefined>(() => {
  if (inputError.value) return inputError.value
  if (outputError.value) return result.value ? 'download_start_failed' : 'processing_failed'
  return undefined
})
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (reading.value) return 'reading'
  if (agentError.value) return 'error'
  if (processing.value) return 'processing'
  if (cancelled.value) return 'cancelled'
  if (current.value) return 'completed'
  if (result.value) return 'stale'
  return previewSize.value ? 'ready' : 'idle'
})
const resultBinding = computed(() => {
  const task = execution.value
  if (!task || !result.value || agentState.value !== 'completed') return {}
  return {
    'data-agent-input-revision': task.revision,
    'data-agent-execution-id': task.id,
    'data-agent-applied-width': result.value.width,
    'data-agent-applied-height': result.value.height,
    'data-agent-applied-format': result.value.mimeType,
    'data-agent-applied-quality': transformEncoderQuality,
    'data-agent-output-bytes': result.value.blob.size,
    'data-agent-outcome': 'converted',
  }
})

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
  inputRevision.value++
  inputType.value = undefined
  inputError.value = undefined
  cancelled.value = false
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
  const token = inputRevision.value
  const active = new AbortController()
  controller = active
  file.value = selected
  reading.value = true
  state.value = 'selected'
  try {
    // The original HEIC stays selected; only this display source is encoded as PNG.
    const [preview, header] = await Promise.all([
      previewProcessor.process({ kind: 'heic', file: selected, mimeType: 'image/png' }, { signal: active.signal }),
      selected.slice(0, 12).arrayBuffer(),
    ])
    if (token !== inputRevision.value || active.signal.aborted) return
    inputType.value = heifContainerType(header)
    if (!inputType.value) inputError.value = 'unsupported_format'
    previewSize.value = { width: preview.width, height: preview.height }
    previewBlob.value = preview.blob
  }
  catch (cause) {
    if (token !== inputRevision.value || active.signal.aborted) return
    const failure = imageCompressionError(cause, 'Unable to prepare a preview of this HEIC image.')
    inputError.value = failure.code === 'unsupported-format' ? 'unsupported_format'
      : failure.code === 'invalid-input' ? 'invalid_input' : 'input_read_failed'
    error.value = failure.message
    state.value = 'error'
  }
  finally {
    if (token === inputRevision.value) {
      previewProcessor.dispose()
      reading.value = false
      controller = undefined
    }
  }
}

function invalidSelection(selection: { code: 'type' | 'size' | 'count' }) {
  reset()
  inputError.value = selection.code === 'type' ? 'unsupported_format' : 'invalid_input'
  error.value = selection.code === 'count' ? 'Choose one image at a time.' : 'Unsupported image format. Choose a HEIC or HEIF image.'
  state.value = 'error'
}

async function convertImage() {
  if (!file.value || reading.value || processing.value || (isAgentMode.value && !inputType.value)) return
  cancelled.value = false
  execution.value = { id: (execution.value?.id ?? 0) + 1, revision: inputRevision.value, size: previewSize.value }
  await runTransform({ kind: 'heic', file: file.value, mimeType: 'image/jpeg' })
}

function cancel() {
  if (!processing.value) return
  cancelled.value = true
  cancelTransform()
}

function downloadImage() {
  if (!current.value || (isAgentMode.value && agentState.value !== 'completed')) return
  outputError.value = ''
  saveResult()
}

useAgentDocument(() => {
  mounted.value = false
  reset()
})
onMounted(() => { mounted.value = true })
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
      agent-regions
      data-agent-tool="heic-to-jpg"
      :data-agent-version="agentContractVersion"
      :data-agent-mode="mode"
      :data-agent-state="agentState"
      :data-agent-error="agentError"
      :data-agent-input-revision="inputRevision"
      :data-agent-input-type="inputType"
      :data-agent-input-width="previewSize?.width"
      :data-agent-input-height="previewSize?.height"
      :data-agent-preview-format="previewBlob?.type"
      :data-agent-effective-format="previewSize ? 'image/jpeg' : undefined"
      :data-agent-effective-width="previewSize?.width"
      :data-agent-effective-height="previewSize?.height"
      :data-agent-effective-quality="previewSize ? transformEncoderQuality : undefined"
      :data-agent-execution-id="execution?.id ?? 0"
      :data-agent-execution-revision="execution?.revision"
      v-bind="resultBinding"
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
            :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
            :accept="heifAccept"
            :primary-text="t('pages.heic.drop')"
            :multiple="false"
            :local-only="true"
            :paste="true"
            @select="selectImage"
            @invalid="invalidSelection"
          />
        </div>
        <div v-else class="tool-page-stage" :aria-busy="reading">
          <button v-if="previewUrl" data-agent-id="preview-source" type="button" class="tool-page-zoom" :aria-label="t('common.previewOriginalNamed', { name: file.name })" @click="openPreview">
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
            <button data-agent-id="replace" type="button" class="tool-page-button tool-page-button-quiet tool-page-file-action" @click="replaceImage">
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
          <button v-if="outputUrl" data-agent-id="preview" type="button" class="tool-page-zoom" :aria-label="t('common.previewProcessed')" @click="openOutputPreview">
            <ImageLoader :src="outputUrl" :alt="t('common.processedImage')" fit="contain" />
          </button>
          <div v-else class="tool-page-placeholder">
            <UIcon name="i-lucide-image" class="tool-page-placeholder-icon" aria-hidden="true" />
            <p>{{ processing ? t('common.processingImage') : t('pages.heic.placeholder') }}</p>
          </div>
        </div>
      </template>
      <template #output-meta>
        <p class="tool-page-file-meta" :data-agent-id="current ? 'result' : undefined" v-bind="resultBinding">{{ outputMeta ? userMessage(outputMeta) : t('pages.heic.waiting') }}</p>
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
              <button data-agent-id="submit" type="submit" class="tool-page-button tool-page-button-primary" :disabled="!file || reading || processing || (isAgentMode && !inputType)">
                <UIcon name="i-lucide-arrow-right-left" aria-hidden="true" />{{ processing ? t('common.processing') : t('pages.heic.action') }}
              </button>
              <button v-if="processing" data-agent-id="cancel" type="button" class="tool-page-button tool-page-button-quiet" @click="cancel">{{ t('common.cancel') }}</button>
              <button v-if="current" data-agent-id="download" v-bind="resultBinding" type="button" class="tool-page-button tool-page-button-quiet" @click="downloadImage">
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

    <ToolStory v-if="!isAgentMode" class="heic-story" :story="tool.story" />
    <ToolsFacts v-if="!isAgentMode" id="heic-to-jpg" />
    <ToolsGuide v-if="!isAgentMode" id="heic-to-jpg" />
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems" />
    <ImagePreviewer v-model:open="outputPreviewOpen" :items="localizedOutputItems">
      <template #actions>
        <button v-if="current" type="button" data-agent-id="preview-download" v-bind="resultBinding" class="tool-page-button tool-page-button-primary" @click.stop="downloadImage">{{ t('common.download') }}</button>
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
