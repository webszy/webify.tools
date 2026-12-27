<script setup lang="ts">
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import type { CompressImageOutcome } from '~/agent/tools/compress-image'
import TransformToolLayout, { type TransformStatus } from '~/components/tools/TransformToolLayout.vue'
import type { PreviewImage } from '~/components/image/types'
import { isSupportedLocale, supportedLocales } from '~/config/locales'
import { ProcessingError } from '~/processing/errors'
import { compressionMimeTypes, compressionQuality } from '~/processing/image-compression/constraints'
import { calculateSizeSavings, compressedImageFilename, formatImageBytes, imageCompressionError, readCompressionImageMetadata } from '~/processing/image-compression/image'
import { ImageCompressionProcessor } from '~/processing/image-compression/processor'
import type { CompressionImageMetadata, ImageCompressionResult } from '~/processing/image-compression/types'
import type { ProcessingProgress } from '~/processing/types'

definePageMeta({ layout: 'default' })
const { t, htmlLang, locale, localePath, switchLanguagePath } = useI18n()
const { isAgentMode, mode } = useAgentMode()
const toolId = 'compress-image'
const toolPath = '/image-tools/compress-image'
const tool = useLocalizedTool(toolId)
const category = useCategoryCopy('image-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
  robots: () => isAgentMode.value ? 'noindex, nofollow' : undefined,
})
if (!isAgentMode.value) {
  useBreadcrumbStructuredData(() => [
    { name: category.value.name, path: localePath('/image-tools') },
    { name: tool.value.name, path: localePath(toolPath) },
  ])
}
const userMessage = useUserMessage()

function changeAgentLanguage(event: Event) {
  const select = event.currentTarget
  if (select instanceof HTMLSelectElement && isSupportedLocale(select.value)) {
    window.location.assign(switchLanguagePath(select.value))
  }
}

// Resource creation is restricted to client-side user actions, including Worker
// and WASM initialization. Large binary data stays outside Vue's deep reactivity.
const processor = new ImageCompressionProcessor()
const file = shallowRef<File | null>(null)
const metadata = shallowRef<CompressionImageMetadata | null>(null)
type CompressionExecution = {
  id: number
  inputRevision: number
  quality: number | undefined
}
type CompressionOutput = Pick<ImageCompressionResult, 'blob' | 'mimeType' | 'width' | 'height'> & CompressionExecution & { source: File }
const mounted = ref(false)
const inputRevision = ref(0)
const execution = shallowRef<CompressionExecution>()
const result = shallowRef<CompressionOutput | null>(null)
const outputUrl = ref('')
const previewOpen = ref(false)
const originalUrl = ref('')
const originalPreviewOpen = ref(false)
const quality = ref<number>(compressionQuality.default)
const qualityInput = ref(String(quality.value))
const state = ref<'idle' | 'selected' | 'processing' | 'success' | 'error'>('idle')
const reading = ref(false)
const error = shallowRef<{ code: AgentErrorCode, message: string } | null>(null)
const notice = ref<'' | 'cancelled' | 'settingsChanged'>('')
const progress = shallowRef<ProcessingProgress>({ value: 0 })
const showProcessing = ref(false)
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
let controller: AbortController | undefined
let generation = 0
let statusTimer: ReturnType<typeof setTimeout> | undefined
let downloadTimer: ReturnType<typeof setTimeout> | undefined
let downloadUrl = ''

const processing = computed(() => state.value === 'processing')
const isPng = computed(() => (metadata.value?.mimeType ?? file.value?.type) === 'image/png')
const effectiveQuality = computed(() => isPng.value ? undefined : quality.value)
const isResultValid = computed(() => state.value === 'success' && !!result.value
  && result.value.source === file.value && result.value.quality === effectiveQuality.value)
const transformStatus = computed<TransformStatus>(() => processing.value ? 'processing' : isResultValid.value ? 'success' : metadata.value ? 'ready' : 'idle')
const formatLabel = computed(() => ({ 'image/jpeg': 'JPEG', 'image/webp': 'WebP', 'image/png': 'PNG' })[metadata.value?.mimeType ?? 'image/jpeg'])
const qualityLabel = computed(() => quality.value < 60 ? t('pages.compress.smaller') : quality.value < 85 ? t('pages.compress.balanced') : t('pages.compress.higher'))
const savings = computed(() => result.value ? calculateSizeSavings(result.value.source.size, result.value.blob.size) : null)
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (reading.value) return 'reading'
  if (error.value) return 'error'
  if (processing.value) return 'processing'
  if (isResultValid.value) return 'completed'
  if (result.value) return 'stale'
  if (notice.value === 'cancelled' || notice.value === 'settingsChanged') return 'cancelled'
  return metadata.value ? 'ready' : 'idle'
})
const outcome = computed<CompressImageOutcome | undefined>(() => {
  if (agentState.value !== 'completed') return
  return savings.value?.isSmaller ? 'compressed' : 'unchanged'
})
function appliedParameters(task: CompressionExecution) {
  return {
    'data-agent-applied-mode': task.quality === undefined ? 'lossless' : 'quality',
    'data-agent-applied-quality': task.quality,
  }
}
const applied = computed(() => execution.value?.inputRevision === inputRevision.value ? appliedParameters(execution.value) : {})
const resultBinding = computed(() => {
  const output = result.value
  if (!output || !outcome.value) return {}
  return {
    'data-agent-input-revision': output.inputRevision,
    'data-agent-execution-id': output.id,
    'data-agent-outcome': outcome.value,
    ...appliedParameters(output),
  }
})
const savingsLabel = computed(() => {
  const ratio = savings.value?.savedRatio ?? 0
  if (ratio < 0.001) return t('pages.compress.underTenth')
  const percentage = Math.min(99.9, Math.round(ratio * 1000) / 10)
  return t('pages.compress.percentSmaller', { percent: new Intl.NumberFormat(htmlLang.value, { maximumFractionDigits: 1 }).format(percentage) })
})
const actionLabel = computed(() => {
  if (processing.value) return t('pages.compress.compressing')
  if (result.value || notice.value === 'settingsChanged') return t('pages.compress.recompress')
  return isPng.value ? t('pages.compress.compressPng') : t('pages.compress.compressImage')
})
const downloadLabel = computed(() => savings.value?.isSmaller ? t('common.download') : t('pages.compress.downloadOriginal'))
const outputMode = computed(() => {
  if (!savings.value?.isSmaller) return t('pages.compress.original')
  return result.value?.quality === undefined ? t('pages.compress.losslessPng') : t('pages.compress.qualityMode', { value: result.value.quality })
})
const outputAlt = computed(() => t(savings.value?.isSmaller ? 'pages.compress.altCompressed' : 'pages.compress.altOriginal', { name: file.value?.name ?? '' }))
const outputFilename = computed(() => {
  if (!result.value || !file.value) return ''
  return savings.value?.isSmaller ? compressedImageFilename(file.value.name, result.value.mimeType) : file.value.name
})
const originalPreviewItems = computed<PreviewImage[]>(() => originalUrl.value && file.value && metadata.value ? [{
  id: originalUrl.value,
  src: originalUrl.value,
  alt: t('pages.compress.altOriginal', { name: file.value.name }),
  label: file.value.name,
  meta: `${formatLabel.value} · ${metadata.value.width} × ${metadata.value.height} · ${formatImageBytes(file.value.size)}`,
}] : [])
const previewItems = computed<PreviewImage[]>(() => result.value && outputUrl.value ? [{
  id: outputUrl.value,
  src: outputUrl.value,
  alt: outputAlt.value,
  label: isResultValid.value ? file.value?.name : undefined,
  meta: isResultValid.value
    ? `${result.value.width} × ${result.value.height} · ${formatImageBytes(result.value.blob.size)} · ${outputMode.value}`
    : `${t('pages.compress.recompress')} · ${outputMode.value}`,
}] : [])
const statusMessage = computed(() => {
  if (reading.value) return t('pages.compress.reading')
  if (processing.value) return showProcessing.value ? (progress.value.message ? userMessage(progress.value.message) : t('pages.compress.compressingImage')) : ''
  if (notice.value === 'cancelled') return t('errors.compressionCancelledReady')
  if (notice.value === 'settingsChanged') return t('pages.compress.settingsChanged')
  if (isResultValid.value) return savings.value?.isSmaller ? t('pages.compress.complete', { savings: savingsLabel.value }) : t('pages.compress.alreadyDownload')
  return ''
})

watch(quality, value => {
  qualityInput.value = String(value)
  if (!metadata.value || isPng.value || (!result.value && !processing.value)) return
  if (processing.value) cancel()
  releaseDownload()
  error.value = null
  state.value = 'selected'
  notice.value = 'settingsChanged'
}, { flush: 'sync' })

function updateQualityInput(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  qualityInput.value = input.value
  const value = input.valueAsNumber
  if (Number.isInteger(value) && value >= compressionQuality.min && value <= compressionQuality.max) quality.value = value
}

function commitQualityInput() {
  const value = Number(qualityInput.value)
  if (qualityInput.value.trim() && Number.isFinite(value)) {
    quality.value = Math.min(compressionQuality.max, Math.max(compressionQuality.min, Math.round(value)))
  }
  qualityInput.value = String(quality.value)
}

// The original had no persistent preview URL. Both original views share this
// page-owned URL; it changes only with the validated input, never with quality.
watch(() => metadata.value ? file.value : null, (original, _previous, onCleanup) => {
  if (!original) return
  const url = URL.createObjectURL(original)
  originalUrl.value = url
  onCleanup(() => {
    originalPreviewOpen.value = false
    originalUrl.value = ''
    URL.revokeObjectURL(url)
  })
}, { flush: 'sync' })

function openOriginalPreview(event: MouseEvent) {
  if (!originalUrl.value) return
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
  originalPreviewOpen.value = true
}

function releaseDownload() {
  clearTimeout(downloadTimer)
  if (downloadUrl) URL.revokeObjectURL(downloadUrl)
  downloadUrl = ''
}

function clearResult() {
  previewOpen.value = false
  if (outputUrl.value) URL.revokeObjectURL(outputUrl.value)
  outputUrl.value = ''
  result.value = null
  releaseDownload()
}

function reset() {
  generation++
  inputRevision.value++
  controller?.abort()
  controller = undefined
  processor.dispose()
  clearTimeout(statusTimer)
  showProcessing.value = false
  clearResult()
  file.value = null
  metadata.value = null
  quality.value = compressionQuality.default
  qualityInput.value = String(quality.value)
  reading.value = false
  error.value = null
  notice.value = ''
  progress.value = { value: 0 }
  state.value = 'idle'
}

async function replaceImage() {
  reset()
  await nextTick()
  pickerArea.value?.querySelector('button')?.focus({ preventScroll: true })
}

function compressionFailure(failure: ProcessingError, fallback: 'input_read_failed' | 'processing_failed') {
  const code: AgentErrorCode = failure.code === 'unsupported-format' ? 'unsupported_format'
    : failure.code === 'invalid-input' ? 'invalid_input' : fallback
  return { code, message: failure.message }
}

async function selectImage(files: File[]) {
  reset()
  const selected = files[0]
  if (!selected) return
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
    // Selection only reads and validates the original. Compression is explicit.
  }
  catch (cause) {
    if (token !== generation || current.signal.aborted) return
    const failure = imageCompressionError(cause, 'Unable to read this image.')
    error.value = compressionFailure(failure, 'input_read_failed')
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
  reset()
  error.value = {
    code: selection.code === 'type' ? 'unsupported_format' : 'invalid_input',
    message: selection.code === 'count' ? 'Choose one image at a time.' : 'Unsupported image format. Choose a JPEG, WebP, or static PNG.',
  }
  state.value = 'error'
}

async function compress() {
  const original = file.value
  if (!original || !metadata.value || reading.value || processing.value) return
  const task = { id: (execution.value?.id ?? 0) + 1, inputRevision: inputRevision.value, quality: effectiveQuality.value }
  execution.value = task
  controller?.abort()
  const token = ++generation
  const current = new AbortController()
  controller = current
  clearResult()
  error.value = null
  notice.value = ''
  progress.value = { value: 0, stage: 'preparing', message: isPng.value ? 'Preparing PNG optimizer…' : 'Preparing image…' }
  showProcessing.value = false
  state.value = 'processing'
  // Fast encodes complete immediately; no minimum loading duration is imposed.
  statusTimer = setTimeout(() => { if (token === generation) showProcessing.value = true }, 180)
  try {
    const compressed = await processor.process({ file: original, quality: task.quality }, {
      signal: current.signal,
      onProgress: value => { if (token === generation && !current.signal.aborted) progress.value = value },
    })
    if (token !== generation || current.signal.aborted || original !== file.value || task.quality !== effectiveQuality.value) return
    const blob = compressed.blob.size < original.size ? compressed.blob : original
    const { width, height, mimeType } = compressed
    outputUrl.value = URL.createObjectURL(blob)
    result.value = { ...task, source: original, blob, width, height, mimeType }
    state.value = 'success'
  }
  catch (cause) {
    if (token !== generation) return
    if (current.signal.aborted || (cause instanceof ProcessingError && cause.code === 'cancelled')) {
      state.value = 'selected'
      notice.value = 'cancelled'
    }
    else {
      const failure = imageCompressionError(cause, isPng.value ? 'Unable to compress this PNG.' : 'Unable to compress this image.')
      error.value = compressionFailure(failure, 'processing_failed')
      state.value = 'error'
    }
  }
  finally {
    if (token === generation) {
      clearTimeout(statusTimer)
      showProcessing.value = false
      controller = undefined
    }
  }
}

function cancel() {
  if (!processing.value) return
  generation++
  controller?.abort()
  controller = undefined
  clearTimeout(statusTimer)
  showProcessing.value = false
  progress.value = { value: 0 }
  state.value = 'selected'
  notice.value = 'cancelled'
}

function openPreview(event: MouseEvent) {
  if (!outputUrl.value) return
  // Preserve the trigger for WebKit and the shared previewer's focus restore.
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
  previewOpen.value = true
}

function downloadImage() {
  if (!isResultValid.value || !result.value) {
    if (result.value) notice.value = 'settingsChanged'
    return
  }
  try {
    releaseDownload()
    downloadUrl = URL.createObjectURL(result.value.blob)
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = outputFilename.value
    document.body.append(link)
    try { link.click() }
    finally { link.remove() }
    error.value = null
    downloadTimer = setTimeout(releaseDownload, 60_000)
  }
  catch {
    releaseDownload()
    error.value = { code: 'download_start_failed', message: 'Unable to download this image. Try again.' }
  }
}

// A page kept in the back/forward cache can leave without unmounting.
function leaveAgentDocument() {
  mounted.value = false
  reset()
  execution.value = undefined
}

function restoreAgentDocument(event: PageTransitionEvent) {
  if (event.persisted) window.location.reload()
}

onMounted(() => {
  if (isAgentMode.value) {
    window.addEventListener('pagehide', leaveAgentDocument)
    window.addEventListener('pageshow', restoreAgentDocument)
  }
  mounted.value = true
})
onBeforeUnmount(() => {
  if (isAgentMode.value) {
    window.removeEventListener('pagehide', leaveAgentDocument)
    window.removeEventListener('pageshow', restoreAgentDocument)
  }
  reset()
})
</script>

<template>
  <div class="compression-tool">
    <nav v-if="!isAgentMode" :aria-label="t('common.breadcrumb')" class="compression-breadcrumb">
      <NuxtLink :to="localePath('/image-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>
    <header class="compression-heading" :class="{ 'compression-agent': isAgentMode }">
      <ToolsPageTitle><h1>{{ tool.name }}</h1></ToolsPageTitle>
      <template v-if="isAgentMode">
        <strong>{{ t('pages.compress.agentMode') }}</strong>
        <div>
          <select :aria-label="t('nav.language')" @change="changeAgentLanguage">
            <option v-for="language in supportedLocales" :key="language.code" :value="language.code" :lang="language.htmlLang" :selected="locale === language.code">
              {{ language.name }}
            </option>
          </select>
          <a :href="localePath(toolPath)" class="compression-button compression-button-quiet">{{ t('pages.compress.normalMode') }}</a>
        </div>
      </template>
      <p v-else>{{ tool.description }}</p>
    </header>

    <TransformToolLayout
      agent-regions
      :data-agent-tool="toolId"
      :data-agent-version="agentContractVersion"
      :data-agent-mode="mode"
      :data-agent-state="agentState"
      :data-agent-error="error?.code"
      :data-agent-input-revision="inputRevision"
      :data-agent-input-type="metadata?.mimeType"
      :data-agent-execution-id="execution?.id ?? 0"
      :data-agent-execution-revision="execution?.inputRevision"
      :data-agent-effective-mode="metadata ? (isPng ? 'lossless' : 'quality') : undefined"
      :data-agent-effective-quality="metadata ? effectiveQuality : undefined"
      :data-agent-outcome="outcome"
      v-bind="applied"
      :input-label="t('pages.compress.original')"
      :output-label="result && !savings?.isSmaller ? t('pages.compress.original') : t('pages.compress.compressed')"
      :status="transformStatus"
      :animate-ready="state === 'selected' && !notice && !error"
      role="region"
      :aria-label="t('pages.compress.workspace')"
    >
      <template #input>
        <div v-if="!file" ref="pickerArea" class="compression-picker">
          <FilePicker
            :accept="compressionMimeTypes.join(',')"
            :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
            :primary-text="t('pages.compress.drop')"
            :multiple="false"
            :local-only="true"
            :paste="true"
            @select="selectImage"
            @invalid="invalidSelection"
          />
        </div>
        <div v-else class="compression-preview-content" :aria-busy="reading">
          <button v-if="originalUrl" data-agent-id="preview-source" type="button" class="compression-preview" :aria-label="t('pages.compress.previewOriginal', { name: file.name })" @click="openOriginalPreview">
            <ImageLoader :src="originalUrl" :alt="t('pages.compress.altOriginal', { name: file.name })" fit="contain" />
          </button>
          <div v-else class="compression-placeholder"><p>{{ t('pages.compress.reading') }}</p></div>
        </div>
      </template>
      <template #input-meta>
        <template v-if="file">
          <div class="compression-file-row">
            <h3 :title="file.name">{{ file.name }}</h3>
            <button type="button" data-agent-id="replace" class="compression-button compression-button-quiet compression-file-action" @click="replaceImage">
              <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('common.replaceImage') }}
            </button>
          </div>
          <p v-if="metadata" class="compression-file-meta">{{ formatLabel }} <span aria-hidden="true">·</span> {{ metadata.width }} × {{ metadata.height }} <span aria-hidden="true">·</span> {{ formatImageBytes(file.size) }}</p>
        </template>
        <p v-else class="compression-file-meta">{{ t('pages.compress.formats') }}</p>
      </template>
      <template #output>
        <div class="compression-preview-content" :aria-busy="processing">
          <button v-if="outputUrl" type="button" data-agent-id="preview" class="compression-preview" :aria-label="t(savings?.isSmaller ? 'pages.compress.previewCompressed' : 'pages.compress.previewOriginal', { name: file?.name ?? '' })" @click="openPreview">
            <ImageLoader :src="outputUrl" :alt="outputAlt" fit="contain" />
          </button>
          <div v-else class="compression-placeholder">
            <UIcon name="i-lucide-image" class="compression-placeholder-icon" aria-hidden="true" />
            <p>{{ t('pages.compress.placeholder') }}</p>
          </div>
        </div>
      </template>
      <template #output-meta>
        <template v-if="result && savings">
          <div class="compression-file-row" :data-agent-id="outcome ? 'result' : undefined" v-bind="resultBinding">
            <h3 :title="outputFilename">{{ outputFilename }}</h3>
            <button
              type="button"
              class="compression-button compression-button-quiet compression-file-action"
              :data-agent-id="outcome ? 'download' : undefined"
              v-bind="resultBinding"
              :disabled="!isResultValid"
              :aria-label="downloadLabel"
              @click.stop="downloadImage"
            >
              <UIcon name="i-lucide-download" aria-hidden="true" />{{ downloadLabel }}
            </button>
          </div>
          <p class="compression-file-meta">{{ formatLabel }} <span aria-hidden="true">·</span> {{ result.width }} × {{ result.height }} <span aria-hidden="true">·</span> {{ formatImageBytes(result.blob.size) }}</p>
          <p v-if="!isResultValid" class="compression-file-meta">{{ outputMode }} · {{ t('pages.compress.recompress') }}</p>
          <p v-else-if="savings.isSmaller" class="compression-file-savings">{{ savingsLabel }} <span aria-hidden="true">·</span> {{ t('pages.compress.saved', { bytes: formatImageBytes(savings.savedBytes) }) }}</p>
          <div v-else class="compression-optimized">
            <strong>{{ t('pages.compress.alreadyTitle') }}</strong>
            <p>{{ t('pages.compress.alreadyBody') }}</p>
          </div>
        </template>
        <p v-else class="compression-file-meta">{{ processing ? t('pages.compress.compressing') : t('pages.compress.waiting') }}</p>
      </template>
      <template #controls>
        <form :aria-label="t('pages.compress.settings')" @submit.prevent="compress">
          <div class="compression-control-bar">
            <fieldset :disabled="!metadata || reading || processing" class="compression-settings">
              <legend class="sr-only">{{ t('pages.compress.settings') }}</legend>
              <p id="compression-metadata-note" class="compression-metadata-note">{{ t('pages.compress.metadataNote') }}</p>
              <div v-if="isPng" class="compression-lossless" data-agent-id="lossless">
                <strong>{{ t('pages.compress.lossless') }}</strong>
                <p>{{ t('pages.compress.pixelPerfect') }}</p>
              </div>
              <div v-else class="compression-quality">
                <label id="compression-quality-label" for="compression-quality-value">{{ t('pages.compress.quality') }}</label>
                <input
                  id="compression-quality"
                  v-model.number="quality"
                  data-agent-id="quality-slider"
                  class="compression-quality-slider"
                  type="range"
                  :min="compressionQuality.min"
                  :max="compressionQuality.max"
                  :step="compressionQuality.step"
                  aria-labelledby="compression-quality-label"
                  aria-describedby="compression-metadata-note"
                  :aria-valuetext="t('pages.compress.qualityValue', { quality, label: qualityLabel })"
                  :style="{ '--quality-fill': (quality - compressionQuality.min) / (compressionQuality.max - compressionQuality.min) * 100 + '%' }"
                >
                <input
                  id="compression-quality-value"
                  data-agent-id="quality"
                  :value="qualityInput"
                  class="compression-quality-value"
                  type="number"
                  inputmode="numeric"
                  :min="compressionQuality.min"
                  :max="compressionQuality.max"
                  :step="compressionQuality.step"
                  aria-describedby="compression-metadata-note"
                  @input="updateQualityInput"
                  @blur="commitQualityInput"
                  @keydown.enter.prevent="commitQualityInput"
                >
                <span class="compression-quality-description">{{ qualityLabel }}</span>
              </div>
            </fieldset>
            <div class="compression-actions">
              <button type="submit" data-agent-id="submit" class="compression-button compression-button-primary" :disabled="!metadata || reading || processing">
                <UIcon name="i-lucide-minimize-2" aria-hidden="true" />{{ actionLabel }}
              </button>
              <button v-if="processing" type="button" data-agent-id="cancel" class="compression-button compression-button-quiet" @click="cancel">{{ t('common.cancel') }}</button>
            </div>
          </div>
        </form>
        <p class="compression-status" :class="{ 'compression-status-hidden': !statusMessage || isResultValid }" role="status" aria-live="polite" aria-atomic="true">
          <UIcon v-if="processing && showProcessing" name="i-lucide-loader-circle" class="compression-status-spinner" aria-hidden="true" />
          {{ statusMessage }}
        </p>
        <p v-if="error" class="compression-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error.message) }}</p>
      </template>
    </TransformToolLayout>

    <ImagePreviewer v-model:open="originalPreviewOpen" :items="originalPreviewItems" />
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems">
      <template #actions>
        <button
          v-if="result"
          type="button"
          :data-agent-id="outcome ? 'preview-download' : undefined"
          v-bind="resultBinding"
          :disabled="!isResultValid"
          :aria-label="downloadLabel"
          :title="isResultValid ? downloadLabel : statusMessage"
          @click.stop="downloadImage"
        >
          <UIcon name="i-lucide-download" aria-hidden="true" />
        </button>
      </template>
    </ImagePreviewer>
    <LazyToolsCompressImageContent v-if="!isAgentMode" />
  </div>
</template>

<style scoped>
.compression-tool {
  max-width: 960px;
  margin-inline: auto;
}
.compression-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.compression-breadcrumb a { transition: color 180ms ease; }
.compression-breadcrumb a:hover { color: var(--color-primary); }
.compression-breadcrumb > .iconify { width: 13px; height: 13px; }
.compression-heading { margin-bottom: 28px; }
.compression-tool .compression-heading h1 { margin: 0 0 12px; font-size: 42px; line-height: 1.12; font-weight: 700; letter-spacing: -.035em; }
.compression-tool p { margin: 0; color: var(--color-secondary); font-size: 13px; line-height: 1.6; }
.compression-tool .compression-heading p { font-size: 15px; }
.compression-agent { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; margin-bottom: 20px; }
.compression-tool .compression-heading.compression-agent h1 { margin: 0; font-size: 28px; }
.compression-agent strong { margin-inline-end: auto; padding: 3px 9px; border-radius: 8px; background: var(--color-primary-fixed); color: var(--color-primary); font-size: 12px; font-weight: 600; }
.compression-agent > div { display: flex; align-items: center; gap: 4px; }
.compression-agent select { min-height: 44px; padding-inline: 8px; border: 1px solid var(--color-outline-variant); border-radius: 10px; background: var(--color-surface-container-lowest); font-size: 13px; }

.compression-picker, .compression-picker :deep(.file-picker), .compression-preview-content { height: 100%; min-width: 0; border-radius: inherit; }
/* Cover the surface border so the picker's existing hover/drag/error borders remain visible. */
.compression-picker :deep(.file-picker-well) { width: calc(100% + 2px); height: calc(100% + 2px); margin: -1px; border: 1px solid transparent; border-radius: inherit; background: transparent; box-shadow: none; padding: 28px 20px; backdrop-filter: none; -webkit-backdrop-filter: none; }
.compression-picker :deep(.file-picker-primary) { font-size: 15px; }
.compression-preview { display: block; width: 100%; height: 100%; padding: 18px; border: 0; background: transparent; cursor: zoom-in; }
.compression-preview :deep(.image-loader) { --color-background: var(--transform-preview-background); height: 100%; }
.compression-preview:focus-visible { outline-offset: -5px; border-radius: inherit; }
.compression-placeholder { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; width: 100%; height: 100%; padding: 24px; text-align: center; }
.compression-placeholder-icon { width: 28px; height: 28px; color: color-mix(in srgb, var(--color-secondary) 40%, white); }
.compression-tool .compression-placeholder p { max-width: 220px; color: var(--color-secondary); font-size: 13px; line-height: 21px; }

.compression-file-row { display: flex; flex-wrap: nowrap; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; min-height: 36px; }
.compression-file-row h3 { flex: 1 1 0%; min-width: 0; margin: 0; overflow: hidden; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.compression-file-action { flex: 0 0 auto; }
.compression-tool .compression-file-meta { color: var(--color-secondary); font-size: 12px; line-height: 20px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.compression-file-meta > span { margin-inline: 3px; }
.compression-tool .compression-file-savings { margin-top: 5px; color: var(--color-primary); font-size: 12px; font-weight: 500; line-height: 20px; font-variant-numeric: tabular-nums; }
.compression-file-savings > span { margin-inline: 3px; }
.compression-optimized { margin-top: 6px; }
.compression-optimized strong { color: var(--color-on-surface-variant); font-size: 12px; font-weight: 500; line-height: 20px; }
.compression-tool .compression-optimized p { font-size: 12px; line-height: 20px; }

.compression-control-bar { display: flex; align-items: center; gap: 28px; min-width: 0; min-height: 80px; padding: 16px 20px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); border-radius: 17px; background: #fff; box-shadow: 0 1px 5px rgb(15 23 42 / 2%); }
.compression-settings { flex: 1; min-width: 0; margin: 0; padding: 0; border: 0; }
.compression-settings:disabled { opacity: .6; }
.compression-quality { display: grid; grid-template-columns: auto minmax(50px, 1fr) auto auto; align-items: center; gap: 12px; }
.compression-quality label { color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; }
.compression-quality-description { min-width: 76px; color: var(--color-secondary); font-size: 11px; line-height: 18px; }
.compression-quality-value { width: 52px; height: 32px; padding: 5px 4px; border: 1px solid var(--transform-preview-border); border-radius: 7px; appearance: textfield; -moz-appearance: textfield; background: var(--transform-preview-background); color: var(--color-on-surface); font-size: 13px; line-height: 20px; text-align: center; font-variant-numeric: tabular-nums; }
.compression-quality-value::-webkit-inner-spin-button, .compression-quality-value::-webkit-outer-spin-button { margin: 0; -webkit-appearance: none; }
.compression-quality-value:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.compression-quality-slider { display: block; width: 100%; height: 28px; margin: 0; appearance: none; -webkit-appearance: none; background: transparent; cursor: pointer; }
.compression-quality-slider:disabled { cursor: default; }
.compression-quality-slider::-webkit-slider-runnable-track { height: 5px; border-radius: 99px; background: linear-gradient(to right, var(--color-primary-container) var(--quality-fill), #e6e8ef var(--quality-fill)); }
.compression-quality-slider::-webkit-slider-thumb { width: 16px; height: 16px; margin-top: -5.5px; border: 1px solid #d4d7e1; border-radius: 50%; appearance: none; -webkit-appearance: none; background: white; box-shadow: 0 1px 4px rgb(15 23 42 / 14%); }
.compression-quality-slider::-moz-range-track { height: 5px; border-radius: 99px; background: #e6e8ef; }
.compression-quality-slider::-moz-range-progress { height: 5px; border-radius: 99px; background: var(--color-primary-container); }
.compression-quality-slider::-moz-range-thumb { width: 14px; height: 14px; border: 1px solid #d4d7e1; border-radius: 50%; background: white; box-shadow: 0 1px 4px rgb(15 23 42 / 14%); }
.compression-quality-slider:focus-visible { border-radius: 4px; outline-offset: 3px; }
.compression-lossless strong { color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; }
.compression-tool .compression-lossless p { margin-top: 3px; font-size: 12px; line-height: 20px; }
.compression-lossless p > span { margin-inline: 3px; }
.compression-actions { display: flex; align-items: center; flex-shrink: 0; gap: 4px; }
.compression-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-width: 0; max-width: 100%; min-height: 44px; padding: 10px 16px; border: 1px solid transparent; border-radius: 10px; font-size: 13px; line-height: 20px; font-weight: 500; white-space: normal; overflow-wrap: anywhere; text-align: center; transition: background-color 180ms ease, color 180ms ease; }
.compression-button > .iconify { flex-shrink: 0; width: 16px; height: 16px; }
.compression-button-primary { color: white; background: var(--color-primary-container); box-shadow: 0 1px 2px rgb(79 70 229 / 10%); }
.compression-button-primary:hover:not(:disabled) { background: var(--color-primary); }
.compression-button-quiet { color: var(--color-secondary); background: transparent; }
.compression-button-quiet:hover:not(:disabled) { color: var(--color-on-surface); background: var(--color-surface-container-low); }
.compression-button:disabled, .image-previewer-actions button:disabled { opacity: .55; cursor: default; }
.compression-file-row .compression-file-action { min-height: 36px; margin-right: -8px; padding: 6px 8px; font-size: 12px; }
.compression-tool .compression-metadata-note { margin-bottom: 6px; color: color-mix(in srgb, var(--color-secondary) 87%, var(--color-surface-container-lowest)); font-size: 10px; font-weight: 400; line-height: var(--text-label-sm--line-height); text-align: left; }
.compression-tool .compression-status { display: flex; align-items: center; justify-content: center; gap: 7px; min-height: 20px; margin-top: 8px; font-size: 12px; text-align: center; }
.compression-tool .compression-status-hidden { position: absolute; width: 1px; height: 1px; min-height: 0; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.compression-status-spinner { width: 14px; height: 14px; animation: compression-spin 1s linear infinite; }
.compression-tool .compression-error { display: flex; align-items: center; justify-content: center; gap: 7px; margin-top: 12px; color: var(--color-error); font-size: 13px; text-align: center; }
.compression-error .iconify { flex-shrink: 0; width: 16px; height: 16px; }

@keyframes compression-spin { to { transform: rotate(360deg); } }
@media (min-width: 768px) and (max-width: 959px) {
  .compression-control-bar { gap: 20px; }
  .compression-quality { gap: 10px; }
  .compression-quality-description { min-width: 64px; }
}
@media (max-width: 767px) {
  .compression-control-bar { flex-direction: column; align-items: stretch; gap: 14px; padding: 16px; }
  .compression-quality { gap: 8px; }
  .compression-quality-description { min-width: 0; font-size: 11px; white-space: nowrap; }
  .compression-actions { gap: 8px; }
  .compression-actions > .compression-button:first-child { flex: 1; }
}
@media (max-width: 639px) {
  .compression-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .compression-tool .compression-heading h1 { font-size: 34px; line-height: 1.15; }
  .compression-tool .compression-heading p { font-size: 14px; }
  .compression-preview { padding: 14px; }
  .compression-file-row { gap: 8px; }
  .compression-file-row .compression-file-action { min-height: 44px; }
  .compression-tool .compression-file-meta { font-size: 11px; }
}
@media (prefers-reduced-motion: reduce) {
  .compression-breadcrumb a, .compression-button { transition: none; }
  .compression-status-spinner { animation: none !important; }
}
</style>
