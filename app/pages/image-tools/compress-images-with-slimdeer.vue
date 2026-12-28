<script setup lang="ts">
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import type { PreviewImage } from '~/components/image/types.ts'
import ToolStory from '~/components/tools/ToolStory.vue'
import TransformToolLayout, { type TransformStatus } from '~/components/tools/TransformToolLayout.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { formatImageBytes, openCompressionImage } from '~/processing/image-compression/image.ts'
import { checkPngdeerFile } from '~/processing/pngdeer/validation.ts'

definePageMeta({ layout: 'default' })
const { t, localePath } = useI18n()
const { mode, isAgentMode } = useAgentMode()
const { localizedTools } = useLocalizedTools()
const related = computed(() => localizedTools.value.filter(item => item.status === 'ready' && item.indexable && ['png-optimizer', 'compress-image', 'compress-image-to-target-size'].includes(item.id)))
const tool = useLocalizedTool('compress-image-with-pngdeer')
const copy = computed(() => tool.value.content)
const category = useCategoryCopy('image-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
const userMessage = useUserMessage()

const file = shallowRef<File | null>(null)
const metadata = shallowRef<Awaited<ReturnType<typeof checkPngdeerFile>> | null>(null)
const previewUrl = ref('')
const previewOpen = ref(false)
const state = ref<'idle' | 'selected' | 'error'>('idle')
const reading = ref(false)
const error = ref('')
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const { message, result, outputUrl, outputMeta, outputPreviewOpen, outputPreviewItems, processing, outputError, outputNotice, runTransform, cancelTransform, resetOutput, openOutputPreview, downloadImage: downloadCurrent } = usePngdeerOutput()
const localizedOutputItems = computed(() => outputPreviewItems.value.map(item => ({ ...item, alt: t('common.processedImage') })))
let controller: AbortController | undefined
const generation = ref(0)
const mounted = ref(false)
const execution = shallowRef<{ id: number, revision: number }>()
const current = computed(() => {
  const image = result.value
  const source = metadata.value
  return !!(image && source && execution.value?.revision === generation.value
    && image.originalSize === file.value?.size && image.mimeType === source.mimeType
    && image.width === source.width && image.height === source.height
    && image.blob.type === source.mimeType && image.blob.size > 0
    && (image.keptOriginal ? image.blob.size === image.originalSize : image.blob.size < image.originalSize))
})
const agentError = computed<AgentErrorCode | undefined>(() => {
  if (error.value) return error.value === 'unsupportedJpeg' ? 'unsupported_format' : 'invalid_input'
  if (outputError.value) return outputError.value === 'downloadFailed' ? 'download_start_failed' : 'processing_failed'
  return undefined
})
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (reading.value) return 'reading'
  if (agentError.value) return 'error'
  if (processing.value) return 'processing'
  if (outputNotice.value === 'cancelled') return 'cancelled'
  if (result.value) return current.value ? 'completed' : 'stale'
  return metadata.value ? 'ready' : 'idle'
})
const resultBinding = computed(() => {
  const task = execution.value
  const image = result.value
  if (!task || !image || agentState.value !== 'completed') return {}
  return {
    'data-agent-input-revision': task.revision,
    'data-agent-execution-id': task.id,
    'data-agent-applied-width': image.width,
    'data-agent-applied-height': image.height,
    'data-agent-applied-format': image.mimeType,
    'data-agent-output-bytes': image.blob.size,
    'data-agent-saved-bytes': image.originalSize - image.blob.size,
    'data-agent-outcome': image.keptOriginal ? 'unchanged' : 'compressed',
  }
})

const transformStatus = computed<TransformStatus>(() => processing.value ? 'processing' : result.value ? 'success' : metadata.value ? 'ready' : 'idle')
const previewItems = computed<PreviewImage[]>(() => previewUrl.value && file.value && metadata.value ? [{
  id: previewUrl.value,
  src: previewUrl.value,
  alt: t('common.originalPreview', { name: file.value.name }),
  label: file.value.name,
  meta: `${metadata.value.mimeType === 'image/jpeg' ? 'JPEG' : 'PNG'} · ${metadata.value.width} × ${metadata.value.height} · ${formatImageBytes(file.value.size)}`,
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
  generation.value++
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
  const token = generation.value
  const current = new AbortController()
  controller = current
  file.value = selected
  reading.value = true
  state.value = 'selected'
  try {
    const info = await checkPngdeerFile(selected, current.signal)
    // Native preview decoder verifies pixels; APNG is intentionally allowed here.
    const preview = await openCompressionImage(selected, current.signal)
    const dimensions = { width: preview.width, height: preview.height }
    preview.dispose()
    if (token !== generation.value || current.signal.aborted) return
    metadata.value = { ...info, ...dimensions }
  }
  catch (cause) {
    if (token !== generation.value || current.signal.aborted) return
    const key = cause instanceof Error ? cause.message : 'invalid'
    error.value = ['invalid', 'tooLarge', 'unsupportedJpeg'].includes(key) ? key : 'invalid'
    file.value = null
    metadata.value = null
    state.value = 'error'
  }
  finally {
    if (token === generation.value) {
      reading.value = false
      controller = undefined
    }
  }
}

function invalidSelection(selection: { code: 'type' | 'size' | 'count' }) {
  reset()
  error.value = selection.code === 'count' ? 'one' : 'invalid'
  state.value = 'error'
}

async function optimizeImage() {
  if (!file.value || !metadata.value || reading.value || processing.value) return
  execution.value = { id: (execution.value?.id ?? 0) + 1, revision: generation.value }
  await runTransform(file.value)
}

function downloadImage() {
  if (!current.value || (isAgentMode.value && agentState.value !== 'completed')) return
  downloadCurrent()
}

onMounted(() => { mounted.value = true })
useAgentDocument(reset)
onBeforeUnmount(reset)
</script>

<template>
  <TransformToolPage
    :title="tool.name"
    :description="tool.description"
    :category-name="category.name"
    category-path="/image-tools"
  >
    <p class="pngdeer-privacy">{{ t('pages.pngdeer.privacy') }}</p>
    <TransformToolLayout
      agent-regions
      data-agent-tool="compress-image-with-pngdeer"
      :data-agent-version="agentContractVersion"
      :data-agent-mode="mode"
      :data-agent-state="agentState"
      :data-agent-error="agentError"
      :data-agent-input-revision="generation"
      :data-agent-input-type="metadata?.mimeType"
      :data-agent-input-animated="metadata?.isAnimated"
      :data-agent-input-width="metadata?.width"
      :data-agent-input-height="metadata?.height"
      :data-agent-input-bytes="metadata ? file?.size : undefined"
      :data-agent-execution-id="execution?.id ?? 0"
      :data-agent-execution-revision="execution?.revision"
      v-bind="resultBinding"
      :input-label="t('pages.compress.original')"
      :output-label="t('pages.pngdeer.outputLabel')"
      :status="transformStatus"
      :animate-ready="state === 'selected' && !error"
      role="region"
      :aria-label="t('pages.pngdeer.workspace')"
    >
      <template #input>
        <div v-if="!file" ref="pickerArea" class="tool-page-picker">
          <FilePicker
            :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
            accept="image/png,image/apng,image/jpeg,.png,.apng,.jpg,.jpeg"
            :primary-text="t('pages.pngdeer.drop')"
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
          <div v-else class="tool-page-placeholder"><p>{{ t('common.readingImage') }}</p></div>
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
          <p v-if="metadata" class="tool-page-file-meta">{{ metadata?.mimeType === 'image/jpeg' ? 'JPEG' : 'PNG / APNG' }} <span aria-hidden="true">·</span> {{ metadata.width }} × {{ metadata.height }} <span aria-hidden="true">·</span> {{ formatImageBytes(file.size) }}</p>
        </template>
        <p v-else class="tool-page-file-meta">PNG / APNG / JPEG</p>
      </template>
      <template #output>
        <div class="tool-page-stage" :aria-busy="processing">
          <button v-if="outputUrl" data-agent-id="preview" type="button" class="tool-page-zoom" :aria-label="t('common.previewProcessed')" @click="openOutputPreview">
            <ImageLoader :src="outputUrl" :alt="t('common.processedImage')" fit="contain" />
          </button>
          <div v-else class="tool-page-placeholder">
            <UIcon name="i-lucide-image" class="tool-page-placeholder-icon" aria-hidden="true" />
            <p>{{ processing ? t('common.processingImage') : t('pages.pngdeer.placeholder') }}</p>
          </div>
        </div>
      </template>
      <template #output-meta>
        <p class="tool-page-file-meta">{{ outputMeta ? userMessage(outputMeta) : t('pages.pngdeer.waiting') }}</p>
        <p v-if="result" :data-agent-id="agentState === 'completed' ? 'result' : undefined" v-bind="resultBinding" class="tool-page-file-meta">{{ t('pages.pngdeer.saved', { size: formatImageBytes(result.originalSize - result.blob.size), percent: ((1 - result.blob.size / result.originalSize) * 100).toFixed(1) }) }}</p>
      </template>
      <template #controls>
        <form :aria-label="t('pages.pngdeer.settings')" @submit.prevent="optimizeImage">
          <div class="tool-page-control-bar">
            <fieldset :disabled="!metadata || reading || processing" class="tool-page-settings">
              <legend class="sr-only">{{ t('pages.pngdeer.settings') }}</legend>
              <div class="tool-page-note">
                <strong>{{ t('pages.pngdeer.automatic') }}</strong>
                <p>{{ t('pages.pngdeer.note') }}</p>
                <p>{{ t('pages.pngdeer.limits') }}</p>
              </div>
            </fieldset>
            <div class="tool-page-actions pngdeer-actions">
              <button data-agent-id="submit" type="submit" class="tool-page-button tool-page-button-primary" :disabled="!metadata || reading || processing">
                <UIcon name="i-lucide-shrink" aria-hidden="true" />{{ processing ? t('common.processing') : t('pages.pngdeer.action') }}
              </button>
              <button v-if="processing" data-agent-id="cancel" type="button" class="tool-page-button tool-page-button-quiet" @click="cancelTransform">{{ t('common.cancel') }}</button>
              <button v-if="result" :data-agent-id="agentState === 'completed' ? 'download' : undefined" v-bind="resultBinding" type="button" class="tool-page-button tool-page-button-quiet" @click="downloadImage">
                <UIcon name="i-lucide-download" aria-hidden="true" />{{ t('common.download') }}
              </button>
            </div>
          </div>
        </form>
        <p v-if="outputNotice" class="tool-page-status" role="status" aria-live="polite">{{ message(outputNotice) }}</p>
        <p v-if="outputError" class="tool-page-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ message(outputError) }}</p>
        <p v-if="error" class="tool-page-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ message(error) }}</p>
      </template>
    </TransformToolLayout>

    <ToolStory v-if="!isAgentMode" :story="tool.story" />
    <div v-if="!isAgentMode" class="pngdeer-content">
      <section>
        <h2>{{ copy.faqTitle }}</h2>
        <template v-for="item in copy.faq" :key="item.question">
          <h3>{{ item.question }}</h3>
          <p class="faq-answer">{{ item.answer }}</p>
        </template>
      </section>
      <section>
        <h2>{{ copy.related }}</h2>
        <ul>
          <li v-for="item in related" :key="item.id">
            <NuxtLink :to="localePath(item.url)">{{ item.name }}</NuxtLink>
            <p>{{ item.description }}</p>
          </li>
        </ul>
      </section>
      <section><p><a href="/vendor/pngdeer/LICENSE.txt" target="_blank" rel="noopener noreferrer">{{ copy.license }}</a></p><a href="/vendor/pngdeer/THIRD_PARTY_LICENSES.txt" target="_blank" rel="noopener noreferrer">{{ copy.licenses }}</a></section>
    </div>
    <ToolsFacts v-if="!isAgentMode" id="compress-image-with-pngdeer" />
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems" />
    <ImagePreviewer v-model:open="outputPreviewOpen" :items="localizedOutputItems">
      <template #actions>
        <button :data-agent-id="agentState === 'completed' ? 'preview-download' : undefined" v-bind="resultBinding" type="button" :aria-label="t('common.download')" :title="t('common.download')" @click.stop="downloadImage">
          <UIcon name="i-lucide-download" aria-hidden="true" />
        </button>
      </template>
    </ImagePreviewer>
  </TransformToolPage>
</template>

<style scoped>
.pngdeer-privacy { margin-bottom: 20px !important; }
.pngdeer-content { min-width: 0; margin-top: 40px; overflow-wrap: anywhere; }
.pngdeer-content section { margin-top: 28px; }
.pngdeer-content h2 { margin: 0 0 10px; color: var(--color-on-surface); font-size: 18px; line-height: 1.5; font-weight: 600; }
.pngdeer-content h3 { margin: 18px 0 7px; color: var(--color-on-surface-variant); font-size: 14px; line-height: 1.5; font-weight: 600; }
.faq-answer { white-space: pre-line; }
.pngdeer-content ul { display: flex; flex-wrap: wrap; gap: 10px 20px; margin: 0; padding: 0; list-style: none; }
.pngdeer-content a { color: var(--color-primary); font-size: 13px; line-height: 1.6; text-decoration: underline; text-underline-offset: 3px; }
@media (max-width: 767px) {
  .transform-layout .pngdeer-actions.tool-page-actions { display: grid; width: 100%; grid-template-columns: repeat(auto-fit, minmax(min(140px, 100%), 1fr)); }
}
</style>
