<script setup lang="ts">
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import ToolStory from '~/components/tools/ToolStory.vue'
import TransformToolLayout, { type TransformStatus } from '~/components/tools/TransformToolLayout.vue'
import type { PreviewImage } from '~/components/image/types'
import { ProcessingError } from '~/processing/errors'
import { imageCompressionError, readCompressionImageMetadata } from '~/processing/image-compression/image'
import type { CompressionImageMetadata, ImageCompressionMimeType } from '~/processing/image-compression/types'
import type { ProcessingProgress } from '~/processing/types'
import { DEFAULT_BACKGROUND, DEFAULT_TARGET_AMOUNT, DEFAULT_TARGET_UNIT, TARGET_PRESETS, type TargetOutputFormat, type TargetUnit } from '~/processing/target-size/constants'
import { assertEncodableDimensions } from '~/processing/target-size/dimensions'
import { targetSizeFilename } from '~/processing/target-size/filename'
import { TargetSizeProcessor } from '~/processing/target-size/processor'
import { imageMayContainTransparency } from '~/processing/target-size/transparency'
import type { TargetSizeResult } from '~/processing/target-size/types'
import { decimalSizeParts, normalizeBackground, parseTargetSize, targetSettingsKey } from '~/processing/target-size/units'

definePageMeta({ layout: 'default', key: 'compress-image-to-target-size' })
const { t, htmlLang, localePath } = useI18n()
const { isAgentMode, mode } = useAgentMode()
const tool = useLocalizedTool('compress-image-to-target-size')
const category = useCategoryCopy('image-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
if (!isAgentMode.value) useBreadcrumbStructuredData(() => [
  { name: category.value.name, path: localePath('/image-tools') },
  { name: tool.value.name, path: localePath('/image-tools/compress-image-to-target-size') },
])
const userMessage = useUserMessage()
const ui = (key: string, vars?: Record<string, string | number>) => t(`tools.compress-image-to-target-size.ui.${key}`, vars)

const processor = new TargetSizeProcessor()
const file = shallowRef<File | null>(null)
const metadata = shallowRef<CompressionImageMetadata | null>(null)
const mayBeTransparent = ref(false)
interface SavedResult extends TargetSizeResult {
  token: string
  settingsKey: string
  targetBytes: number
  inputRevision: number
  executionId: number
  allowResize: boolean
  background?: string
}
const result = shallowRef<SavedResult | null>(null)
const outputUrl = ref('')
const previewOpen = ref(false)
const originalUrl = ref('')
const originalPreviewOpen = ref(false)
const targetAmount = ref(DEFAULT_TARGET_AMOUNT)
const targetUnit = ref<TargetUnit>(DEFAULT_TARGET_UNIT)
const outputFormat = ref<TargetOutputFormat>('keep')
const allowResize = ref(false)
const background = ref(DEFAULT_BACKGROUND)
const state = ref<'idle' | 'selected' | 'processing' | 'error'>('idle')
const reading = ref(false)
const error = ref('')
const notice = ref('')
const progress = shallowRef<ProcessingProgress>({ value: 0 })
const showProcessing = ref(false)
const mounted = ref(false)
const inputRevision = ref(0)
const executionId = ref(0)
const executionRevision = ref<number>()
const inputError = ref<AgentErrorCode>()
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
let controller: AbortController | undefined
let generation = 0
let statusTimer: ReturnType<typeof setTimeout> | undefined
let downloadTimer: ReturnType<typeof setTimeout> | undefined
let downloadUrl = ''

const processing = computed(() => state.value === 'processing')
const parsedTarget = computed(() => parseTargetSize(targetAmount.value, targetUnit.value))
const targetError = computed(() => {
  if (typeof parsedTarget.value !== 'string') return ''
  if (parsedTarget.value === 'too-large') return 'Enter a target size of 20 MB or less.'
  if (parsedTarget.value === 'too-small') return 'Enter a target size of at least 1 KB.'
  return 'Enter a target size greater than zero.'
})
const currentKey = computed(() => {
  if (typeof parsedTarget.value === 'string') return 'invalid'
  return targetSettingsKey({
    targetBytes: parsedTarget.value.bytes,
    outputFormat: outputFormat.value,
    allowResize: allowResize.value,
    background: background.value,
  })
})
const stale = useStaleResult(result, output => output.settingsKey !== currentKey.value)
const targetStatus = computed(() => {
  if (!result.value) return 'idle'
  if (stale.value) return 'stale'
  return result.value.targetAchieved ? 'achieved' : 'missed'
})
const transformStatus = computed<TransformStatus>(() => processing.value ? 'processing' : result.value?.targetAchieved && !stale.value ? 'success' : metadata.value ? 'ready' : 'idle')
const outputMime = computed<ImageCompressionMimeType | undefined>(() => outputFormat.value === 'keep' ? metadata.value?.mimeType : outputFormat.value)
const showBackground = computed(() => outputMime.value === 'image/jpeg' && mayBeTransparent.value)
const formatName = (mime: ImageCompressionMimeType | undefined) => mime === 'image/png' ? 'PNG' : mime === 'image/webp' ? 'WebP' : 'JPEG'
const formatLabel = computed(() => formatName(metadata.value?.mimeType))
const outputFormatName = computed(() => formatName(result.value?.outputFormat))
const progressPercent = computed(() => Math.round((progress.value.value || 0) * 100))
const stageText = computed(() => {
  if (progress.value.stage === 'searching') return ui('stageSearching')
  if (progress.value.stage === 'resizing') return ui('stageResizing')
  if (progress.value.stage === 'optimizing') return ui('stageOptimizing')
  return ui('stagePreparing')
})
const actionLabel = computed(() => processing.value ? ui('compressing') : result.value ? ui('recompress') : ui('compress'))
// A completed search may only yield an over-budget candidate. Keep it inspectable,
// but never give the Agent a download path for a missed target.
const current = computed(() => {
  const output = result.value
  return !!(output && file.value && metadata.value && !processing.value && !stale.value
    && output.inputRevision === inputRevision.value && output.executionId === executionId.value
    && output.settingsKey === currentKey.value && output.outputFormat === outputMime.value
    && output.outputSize === output.blob.size && output.outputSize > 0
    && output.targetAchieved === (output.outputSize <= output.targetBytes)
    && (output.allowResize || (output.outputWidth === metadata.value.width && output.outputHeight === metadata.value.height)))
})
const agentError = computed<AgentErrorCode | undefined>(() => {
  if (inputError.value) return inputError.value
  if (error.value) return result.value ? 'download_start_failed' : 'processing_failed'
  if (metadata.value && targetError.value) return 'invalid_input'
  if (result.value && !stale.value && !current.value) return 'processing_failed'
  return undefined
})
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (reading.value) return 'reading'
  if (agentError.value) return 'error'
  if (processing.value) return 'processing'
  if (current.value) return 'completed'
  if (stale.value) return 'stale'
  if (notice.value) return 'cancelled'
  return metadata.value ? 'ready' : 'idle'
})
const resultBinding = computed(() => {
  const output = result.value
  if (!output || agentState.value !== 'completed') return {}
  return {
    'data-agent-input-revision': output.inputRevision,
    'data-agent-execution-id': output.executionId,
    'data-agent-applied-target-bytes': output.targetBytes,
    'data-agent-applied-format': output.outputFormat,
    'data-agent-applied-allow-resize': output.allowResize,
    'data-agent-applied-background': output.background,
    'data-agent-applied-width': output.outputWidth,
    'data-agent-applied-height': output.outputHeight,
    'data-agent-output-bytes': output.outputSize,
    'data-agent-resized': output.resized,
    'data-agent-preserved-original-bytes': output.preservedOriginalBytes,
    'data-agent-outcome': targetStatus.value,
    'data-agent-failure-reason': output.failureReason,
  }
})
const deliverable = computed(() => agentState.value === 'completed' && !!result.value?.targetAchieved)
const downloadEnabled = computed(() => isAgentMode.value ? deliverable.value : !!result.value && !stale.value)
const downloadLabel = computed(() => result.value && !result.value.targetAchieved ? ui('downloadOver') : ui('download'))
const outputFilename = computed(() => result.value && file.value ? targetSizeFilename(file.value.name, result.value.outputFormat, result.value.token) : '')

function sizeText(bytes: number) {
  const parts = decimalSizeParts(bytes, htmlLang.value)
  return ui('sizeWithBytes', parts)
}
function resolutionText(width: number, height: number) {
  return ui('resolution', { width, height })
}
const reduction = computed(() => {
  if (!result.value) return null
  const original = result.value.originalSize
  const output = result.value.outputSize
  if (!original || Math.abs(original - output) / original < 0.001) return { kind: 'none' as const, label: ui('reductionNone') }
  const percent = new Intl.NumberFormat(htmlLang.value, { maximumFractionDigits: 1 }).format(Math.abs(original - output) / original * 100)
  return original > output
    ? { kind: 'smaller' as const, label: ui('reductionSmaller', { percent }) }
    : { kind: 'larger' as const, label: ui('reductionLarger', { percent }) }
})
const savedText = computed(() => {
  if (!result.value || result.value.originalSize <= result.value.outputSize) return ''
  return ui('bytesSaved', { size: sizeText(result.value.originalSize - result.value.outputSize) })
})
const missReason = computed(() => {
  if (!result.value || result.value.targetAchieved || stale.value) return ''
  if (result.value.failureReason === 'png-lossless') return ui('pngMiss')
  return ui('qualityMiss')
})
const originalPreviewItems = computed<PreviewImage[]>(() => originalUrl.value && file.value && metadata.value ? [{
  id: originalUrl.value,
  src: originalUrl.value,
  alt: ui('altOriginal', { name: file.value.name }),
  label: file.value.name,
  meta: `${formatLabel.value} · ${metadata.value.width} × ${metadata.value.height} · ${sizeText(file.value.size)}`,
}] : [])
const previewItems = computed<PreviewImage[]>(() => result.value && outputUrl.value ? [{
  id: outputUrl.value,
  src: outputUrl.value,
  alt: ui('altCompressed', { name: file.value?.name ?? '' }),
  label: outputFilename.value,
  meta: `${outputFormatName.value} · ${result.value.outputWidth} × ${result.value.outputHeight} · ${sizeText(result.value.outputSize)}`,
}] : [])
const statusMessage = computed(() => {
  if (reading.value) return ui('reading')
  if (processing.value) return showProcessing.value ? `${stageText.value} ${progressPercent.value}%` : ''
  if (notice.value) return userMessage(notice.value)
  if (stale.value) return ui('stale')
  return ''
})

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
}
function stopWork() {
  generation += 1
  controller?.abort()
  controller = undefined
  processor.dispose()
  clearTimeout(statusTimer)
  showProcessing.value = false
}
function clearFile() {
  inputRevision.value++
  inputError.value = undefined
  stopWork()
  clearResult()
  releaseDownload()
  file.value = null
  metadata.value = null
  mayBeTransparent.value = false
  reading.value = false
  error.value = ''
  notice.value = ''
  progress.value = { value: 0 }
  state.value = 'idle'
}
async function replaceImage() {
  clearFile()
  await nextTick()
  pickerArea.value?.querySelector('button')?.focus({ preventScroll: true })
}
async function selectImage(files: File[]) {
  const selected = files[0]
  if (!selected) return
  clearFile()
  const token = generation
  const current = new AbortController()
  controller = current
  file.value = selected
  reading.value = true
  state.value = 'selected'
  try {
    const info = await readCompressionImageMetadata(selected, current.signal)
    if (token !== generation || current.signal.aborted) return
    assertEncodableDimensions(info.width, info.height)
    const transparent = await imageMayContainTransparency(selected, info.mimeType, current.signal)
    if (token !== generation || current.signal.aborted) return
    metadata.value = info
    mayBeTransparent.value = transparent
  }
  catch (cause) {
    if (token !== generation || current.signal.aborted) return
    const failure = imageCompressionError(cause, 'Unable to read this image.')
    inputError.value = failure.code === 'unsupported-format' ? 'unsupported_format'
      : failure.code === 'invalid-input' ? 'invalid_input' : 'input_read_failed'
    error.value = failure.message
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
  clearFile()
  inputError.value = selection.code === 'type' ? 'unsupported_format' : 'invalid_input'
  error.value = selection.code === 'count' ? 'Choose one image at a time.' : 'Unsupported image format. Choose a JPEG, WebP, or static PNG.'
  state.value = 'error'
}
function applyPreset(amount: number, unit: TargetUnit) {
  targetAmount.value = String(amount)
  targetUnit.value = unit
}
function updateAmount(event: Event) {
  const input = event.target
  if (input instanceof HTMLInputElement) targetAmount.value = htmlLang.value === 'es' ? input.value.replace(',', '.') : input.value
}
async function compress() {
  const original = file.value
  const target = parsedTarget.value
  if (!original || !metadata.value || reading.value || processing.value || typeof target === 'string') return
  controller?.abort()
  const token = ++generation
  const current = new AbortController()
  controller = current
  const request = {
    file: original,
    targetBytes: target.bytes,
    outputFormat: outputFormat.value,
    allowResize: allowResize.value,
    background: normalizeBackground(background.value),
  }
  const revision = inputRevision.value
  const id = ++executionId.value
  executionRevision.value = revision
  const appliedBackground = showBackground.value ? request.background.toUpperCase() : undefined
  const settingsKey = targetSettingsKey({
    targetBytes: request.targetBytes,
    outputFormat: request.outputFormat,
    allowResize: request.allowResize,
    background: request.background,
  })
  clearResult()
  error.value = ''
  notice.value = ''
  progress.value = { value: 0, stage: 'preparing' }
  showProcessing.value = false
  state.value = 'processing'
  statusTimer = setTimeout(() => { if (token === generation) showProcessing.value = true }, 180)
  try {
    const compressed = await processor.process(request, {
      signal: current.signal,
      onProgress: value => { if (token === generation && !current.signal.aborted) progress.value = value },
    })
    if (token !== generation || current.signal.aborted) return
    outputUrl.value = URL.createObjectURL(compressed.blob)
    result.value = {
      ...compressed, token: target.token, settingsKey, targetBytes: request.targetBytes,
      inputRevision: revision, executionId: id, allowResize: request.allowResize, background: appliedBackground,
    }
    state.value = 'selected'
  }
  catch (cause) {
    if (token !== generation) return
    if (current.signal.aborted || (cause instanceof ProcessingError && cause.code === 'cancelled')) {
      state.value = metadata.value ? 'selected' : 'idle'
      notice.value = 'Compression cancelled. Your original image is ready.'
    }
    else {
      error.value = imageCompressionError(cause, 'Unable to compress this image.').message
      state.value = metadata.value ? 'selected' : 'error'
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
  generation += 1
  controller?.abort()
  controller = undefined
  processor.dispose()
  clearTimeout(statusTimer)
  showProcessing.value = false
  progress.value = { value: 0 }
  state.value = metadata.value ? 'selected' : 'idle'
  notice.value = 'Compression cancelled. Your original image is ready.'
}
function openPreview(event: MouseEvent) {
  if (!outputUrl.value) return
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
  previewOpen.value = true
}
function downloadImage() {
  if (!result.value || !file.value || !downloadEnabled.value) return
  try {
    releaseDownload()
    downloadUrl = URL.createObjectURL(result.value.blob)
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = outputFilename.value
    document.body.append(link)
    try { link.click() }
    finally { link.remove() }
    downloadTimer = setTimeout(releaseDownload, 60_000)
  }
  catch {
    releaseDownload()
    error.value = 'Unable to download this image. Try again.'
  }
}
watch(currentKey, () => { if (processing.value) cancel() }, { flush: 'sync' })
useAgentDocument(() => {
  mounted.value = false
  clearFile()
})
onMounted(() => { mounted.value = true })
onBeforeUnmount(clearFile)
</script>

<template>
  <div class="compression-tool">
    <nav v-if="!isAgentMode" :aria-label="t('common.breadcrumb')" class="compression-breadcrumb">
      <NuxtLink :to="localePath('/image-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>
    <header class="compression-heading">
      <ToolsPageTitle><h1>{{ tool.name }}</h1></ToolsPageTitle>
      <AgentModeBar v-if="isAgentMode" />
      <p v-else>{{ tool.description }}</p>
    </header>

    <TransformToolLayout
      agent-regions
      data-agent-tool="compress-image-to-target-size"
      :data-agent-version="agentContractVersion"
      :data-agent-mode="mode"
      :data-agent-state="agentState"
      :data-agent-error="agentError"
      :data-agent-input-revision="inputRevision"
      :data-agent-input-type="metadata?.mimeType"
      :data-agent-input-width="metadata?.width"
      :data-agent-input-height="metadata?.height"
      :data-agent-may-be-transparent="metadata ? mayBeTransparent : undefined"
      :data-agent-execution-id="executionId"
      :data-agent-execution-revision="executionRevision"
      :data-agent-effective-target-bytes="metadata && typeof parsedTarget !== 'string' ? parsedTarget.bytes : undefined"
      :data-agent-effective-format="metadata ? outputMime : undefined"
      :data-agent-effective-allow-resize="metadata ? allowResize : undefined"
      :data-agent-effective-background="showBackground ? normalizeBackground(background).toUpperCase() : undefined"
      :data-agent-stage="processing ? progress.stage : undefined"
      v-bind="resultBinding"
      :input-label="ui('original')"
      :output-label="ui('compressed')"
      :status="transformStatus"
      :animate-ready="state === 'selected' && !notice && !error && !targetError"
      role="region"
      :aria-label="ui('workspace')"
    >
      <template #input>
        <div v-if="!file" ref="pickerArea" class="compression-picker">
          <FilePicker
            :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            :primary-text="ui('drop')"
            :multiple="false"
            :local-only="true"
            :paste="true"
            @select="selectImage"
            @invalid="invalidSelection"
          />
        </div>
        <div v-else class="compression-preview-content" :aria-busy="reading">
          <button v-if="originalUrl" type="button" class="compression-preview" :aria-label="ui('previewOriginal', { name: file.name })" @click="openOriginalPreview">
            <ImageLoader :src="originalUrl" :alt="ui('altOriginal', { name: file.name })" fit="contain" />
          </button>
          <div v-else class="compression-placeholder"><p>{{ ui('reading') }}</p></div>
        </div>
      </template>
      <template #input-meta>
        <template v-if="file">
          <div class="compression-file-row">
            <h3 :title="file.name">{{ file.name }}</h3>
            <button data-agent-id="replace" type="button" class="compression-button compression-button-quiet compression-file-action" @click="replaceImage">
              <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('common.replaceImage') }}
            </button>
          </div>
          <p v-if="metadata" class="compression-file-meta">{{ formatLabel }} <span aria-hidden="true">·</span> {{ metadata.width }} × {{ metadata.height }} <span aria-hidden="true">·</span> {{ sizeText(file.size) }}</p>
        </template>
        <p v-else class="compression-file-meta">{{ ui('formats') }}</p>
      </template>
      <template #output>
        <div class="compression-preview-content" :aria-busy="processing">
          <button v-if="outputUrl" data-agent-id="preview" type="button" class="compression-preview" :aria-label="ui('previewCompressed', { name: file?.name ?? '' })" @click="openPreview">
            <ImageLoader :src="outputUrl" :alt="ui('altCompressed', { name: file?.name ?? '' })" fit="contain" />
          </button>
          <div v-else class="compression-placeholder">
            <UIcon name="i-lucide-image" class="compression-placeholder-icon" aria-hidden="true" />
            <p>{{ ui('placeholder') }}</p>
          </div>
        </div>
      </template>
      <template #output-meta>
        <template v-if="result">
          <div class="compression-file-row">
            <h3 :title="outputFilename">{{ outputFilename }}</h3>
            <button
              type="button" class="compression-button compression-button-quiet compression-file-action" data-download
              :data-agent-id="deliverable ? 'download' : undefined" v-bind="deliverable ? resultBinding : {}"
              :disabled="!downloadEnabled" :aria-label="downloadLabel" @click.stop="downloadImage"
            >
              <UIcon name="i-lucide-download" aria-hidden="true" />{{ downloadLabel }}
            </button>
          </div>
          <dl
            class="target-summary"
            :data-agent-id="agentState === 'completed' ? 'result' : undefined"
            v-bind="resultBinding"
            :data-target-status="targetStatus"
            :data-output-bytes="result.outputSize"
            :data-output-width="result.outputWidth"
            :data-output-height="result.outputHeight"
            :data-output-mime="result.outputFormat"
          >
            <div><dt>{{ ui('originalSize') }}</dt><dd>{{ sizeText(result.originalSize) }}</dd></div>
            <div><dt>{{ ui('outputSize') }}</dt><dd>{{ sizeText(result.outputSize) }}</dd></div>
            <div><dt>{{ ui('targetFileSize') }}</dt><dd>{{ sizeText(result.targetBytes) }}</dd></div>
            <div><dt>{{ ui('reduction') }}</dt><dd>{{ reduction?.label }}<template v-if="savedText"> · {{ savedText }}</template></dd></div>
            <div><dt>{{ ui('originalResolution') }}</dt><dd>{{ resolutionText(result.originalWidth, result.originalHeight) }}</dd></div>
            <div><dt>{{ ui('outputResolution') }}</dt><dd>{{ resolutionText(result.outputWidth, result.outputHeight) }}</dd></div>
            <div><dt>{{ ui('outputFormatLabel') }}</dt><dd>{{ outputFormatName }}<template v-if="result.quality != null"> · {{ ui('qualityShown', { quality: result.quality }) }}</template><template v-else-if="result.outputFormat === 'image/png'"> · {{ ui('lossless') }}</template></dd></div>
            <div><dt>{{ ui('targetStatus') }}</dt><dd>{{ targetStatus === 'achieved' ? ui('achieved') : targetStatus === 'missed' ? ui('missed') : ui('stale') }}</dd></div>
          </dl>
          <p v-if="targetStatus === 'achieved' && result.preservedOriginalBytes" class="target-note">{{ ui('alreadyMet') }}</p>
          <p v-else-if="targetStatus === 'missed'" class="target-note">{{ ui('overNote') }} {{ missReason }}</p>
          <p v-if="targetStatus !== 'stale' && result.preservedOriginalBytes" class="target-note">{{ ui('preservedNote') }}</p>
          <p v-if="targetStatus === 'stale'" class="target-note">{{ ui('stale') }}</p>
        </template>
        <p v-else class="compression-file-meta">{{ processing ? ui('compressing') : ui('waiting') }}</p>
      </template>
      <template #controls>
        <form :aria-label="ui('settings')" @submit.prevent="compress">
          <div class="compression-control-bar">
            <fieldset :disabled="!metadata || reading || processing" class="compression-settings">
              <legend class="sr-only">{{ ui('settings') }}</legend>
              <p class="compression-metadata-note">{{ ui('metadataNote') }}</p>
              <div class="target-size-row">
                <label for="target-size-amount">{{ ui('targetSize') }}</label>
                <input id="target-size-amount" data-agent-id="target-amount" data-target-amount :value="htmlLang === 'es' ? targetAmount.replace('.', ',') : targetAmount" class="target-amount" type="text" inputmode="decimal" autocomplete="off" :aria-invalid="targetError ? 'true' : 'false'" @input="updateAmount">
                <label class="sr-only" for="target-size-unit">{{ ui('unitLabel') }}</label>
                <select id="target-size-unit" v-model="targetUnit" data-agent-id="target-unit" data-target-unit class="target-select">
                  <option value="kb">{{ ui('unitKb') }}</option>
                  <option value="mb">{{ ui('unitMb') }}</option>
                </select>
              </div>
              <div class="target-presets" role="group" :aria-label="ui('presetsLabel')">
                <button v-for="preset in TARGET_PRESETS" :key="preset.id" type="button" class="target-preset" :aria-pressed="targetAmount === String(preset.amount) && targetUnit === preset.unit" @click="applyPreset(preset.amount, preset.unit)">{{ preset.amount }} {{ preset.unit === 'mb' ? ui('unitMb') : ui('unitKb') }}</button>
              </div>
              <div class="target-size-row">
                <label for="target-size-format">{{ ui('outputFormat') }}</label>
                <select id="target-size-format" v-model="outputFormat" data-agent-id="output-format" data-output-format class="target-select">
                  <option value="keep">{{ ui('keepFormat') }}</option>
                  <option value="image/jpeg">{{ ui('formatJpeg') }}</option>
                  <option value="image/png">{{ ui('formatPng') }}</option>
                  <option value="image/webp">{{ ui('formatWebp') }}</option>
                </select>
              </div>
              <label class="target-check">
                <input v-model="allowResize" data-agent-id="allow-resize" data-allow-resize type="checkbox">
                <span>{{ ui('allowResize') }}</span>
              </label>
              <p class="compression-metadata-note">{{ ui('resizeHelp') }}</p>
              <div v-if="showBackground" class="target-size-row">
                <label for="target-size-background">{{ ui('background') }}</label>
                <input id="target-size-background" v-model="background" data-agent-id="background" data-background type="color">
                <p class="target-warning" data-transparency-warning>{{ ui('transparencyWarning') }}</p>
              </div>
            </fieldset>
            <div class="compression-actions">
              <button type="submit" data-agent-id="submit" data-compress class="compression-button compression-button-primary" :disabled="!metadata || reading || processing || !!targetError">
                <UIcon name="i-lucide-minimize-2" aria-hidden="true" />{{ actionLabel }}
              </button>
              <button v-if="processing" type="button" data-agent-id="cancel" data-cancel class="compression-button compression-button-quiet" @click="cancel">{{ t('common.cancel') }}</button>
            </div>
          </div>
        </form>
        <p class="compression-status" :class="{ 'compression-status-hidden': !statusMessage }" role="status" aria-live="polite" aria-atomic="true">
          <UIcon v-if="processing && showProcessing" name="i-lucide-loader-circle" class="compression-status-spinner" aria-hidden="true" />
          <span v-if="processing && showProcessing" role="progressbar" :aria-valuenow="progressPercent" aria-valuemin="0" aria-valuemax="100">{{ statusMessage }}</span>
          <template v-else>{{ statusMessage }}</template>
        </p>
        <p v-if="error || (metadata && targetError)" class="compression-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error || targetError) }}</p>
      </template>
    </TransformToolLayout>

    <ImagePreviewer v-model:open="originalPreviewOpen" :items="originalPreviewItems" />
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems">
      <template #actions>
        <button
          v-if="downloadEnabled" type="button" :aria-label="downloadLabel" :title="downloadLabel"
          :data-agent-id="deliverable ? 'preview-download' : undefined" v-bind="deliverable ? resultBinding : {}" @click.stop="downloadImage"
        ><UIcon name="i-lucide-download" aria-hidden="true" /></button>
      </template>
    </ImagePreviewer>
    <ToolStory v-if="!isAgentMode" :story="tool.story" />
    <ToolsTargetSizeContent v-if="!isAgentMode" />
  </div>
</template>

<style scoped>
.compression-tool { max-width: 960px; margin-inline: auto; }
.compression-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.compression-breadcrumb a { transition: color 180ms ease; }
.compression-breadcrumb a:hover { color: var(--color-primary); }
.compression-breadcrumb > .iconify { width: 13px; height: 13px; }
.compression-heading { margin-bottom: 28px; }
.compression-tool .compression-heading h1 { margin: 0 0 12px; font-size: 42px; line-height: 1.12; font-weight: 700; letter-spacing: -.035em; }
.compression-tool p { margin: 0; color: var(--color-secondary); font-size: 13px; line-height: 1.6; }
.compression-tool .compression-heading p { font-size: 15px; }
.compression-picker, .compression-picker :deep(.file-picker), .compression-preview-content { height: 100%; min-width: 0; border-radius: inherit; }
.compression-picker :deep(.file-picker-well) { width: calc(100% + 2px); height: calc(100% + 2px); margin: -1px; border: 1px solid transparent; border-radius: inherit; background: transparent; box-shadow: none; padding: 28px 20px; backdrop-filter: none; -webkit-backdrop-filter: none; }
.compression-picker :deep(.file-picker-primary) { font-size: 15px; }
.compression-preview { display: block; width: 100%; height: 100%; padding: 18px; border: 0; background: transparent; cursor: zoom-in; }
.compression-preview :deep(.image-loader) { --color-background: var(--transform-preview-background); height: 100%; }
.compression-preview:focus-visible { outline-offset: -5px; border-radius: inherit; }
.compression-placeholder { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; width: 100%; height: 100%; padding: 24px; text-align: center; }
.compression-placeholder-icon { width: 28px; height: 28px; color: color-mix(in srgb, var(--color-secondary) 40%, white); }
.compression-tool .compression-placeholder p { max-width: 220px; color: var(--color-secondary); font-size: 13px; line-height: 21px; }
.compression-file-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; min-height: 36px; }
.compression-file-row h3 { flex: 1 1 160px; min-width: 0; margin: 0; overflow: hidden; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.compression-file-action { flex: 0 1 auto; }
.compression-tool .compression-file-meta { color: var(--color-secondary); font-size: 12px; line-height: 20px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.compression-file-meta > span { margin-inline: 3px; }
.compression-control-bar { display: flex; align-items: flex-start; gap: 28px; min-width: 0; padding: 16px 20px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); border-radius: 17px; background: #fff; box-shadow: 0 1px 5px rgb(15 23 42 / 2%); }
.compression-settings { flex: 1; display: grid; gap: 10px; min-width: 0; margin: 0; padding: 0; border: 0; }
.compression-settings:disabled { opacity: .6; }
.compression-actions { display: flex; align-items: center; flex-shrink: 0; gap: 4px; }
.compression-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-width: 0; max-width: 100%; min-height: 44px; padding: 10px 16px; border: 1px solid transparent; border-radius: 10px; font-size: 13px; line-height: 20px; font-weight: 500; white-space: normal; overflow-wrap: anywhere; text-align: center; transition: background-color 180ms ease, color 180ms ease; }
.compression-button > .iconify { flex-shrink: 0; width: 16px; height: 16px; }
.compression-button-primary { color: white; background: var(--color-primary-container); box-shadow: 0 1px 2px rgb(79 70 229 / 10%); }
.compression-button-primary:hover:not(:disabled) { background: var(--color-primary); }
.compression-button-quiet { color: var(--color-secondary); background: transparent; }
.compression-button-quiet:hover:not(:disabled) { color: var(--color-on-surface); background: var(--color-surface-container-low); }
.compression-button:disabled { opacity: .55; cursor: default; }
.compression-file-row .compression-file-action { min-height: 36px; margin-right: -8px; padding: 6px 8px; font-size: 12px; }
.compression-tool .compression-metadata-note { color: color-mix(in srgb, var(--color-secondary) 87%, var(--color-surface-container-lowest)); font-size: 11px; line-height: 1.45; }
.compression-tool .compression-status { display: flex; align-items: center; justify-content: center; gap: 7px; min-height: 20px; margin-top: 8px; font-size: 12px; text-align: center; }
.compression-tool .compression-status-hidden { position: absolute; width: 1px; height: 1px; min-height: 0; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.compression-status-spinner { width: 14px; height: 14px; animation: compression-spin 1s linear infinite; }
.compression-tool .compression-error { display: flex; align-items: center; justify-content: center; gap: 7px; margin-top: 12px; color: var(--color-error); font-size: 13px; text-align: center; }
.compression-error .iconify { flex-shrink: 0; width: 16px; height: 16px; }
.target-size-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; }
.target-size-row label { color: var(--color-on-surface); font-size: 13px; font-weight: 500; }
.target-amount, .target-select { min-height: 36px; padding: 6px 8px; border: 1px solid var(--transform-preview-border); border-radius: 8px; background: var(--transform-preview-background); color: var(--color-on-surface); font-size: 13px; }
.target-amount { width: 7.5rem; font-variant-numeric: tabular-nums; }
.target-select { max-width: 100%; }
.target-presets { display: flex; flex-wrap: wrap; gap: 6px; }
.target-preset { min-height: 36px; padding: 6px 10px; border: 1px solid var(--transform-preview-border); border-radius: 999px; background: white; color: var(--color-on-surface); font-size: 12px; }
.target-preset[aria-pressed="true"] { border-color: var(--color-primary-container); color: var(--color-primary); }
.target-check { display: flex; align-items: flex-start; gap: 8px; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 1.4; }
.target-check input { width: 16px; height: 16px; margin-top: 2px; flex: none; }
.target-warning { flex: 1 1 180px; color: var(--color-secondary); font-size: 12px; }
.target-summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 16px; margin: 10px 0 0; }
.target-summary div { min-width: 0; }
.target-summary dt { color: var(--color-secondary); font-size: 11px; line-height: 1.3; }
.target-summary dd { margin: 0; color: var(--color-on-surface); font-size: 12px; line-height: 1.4; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.target-note { margin-top: 8px; font-size: 12px; line-height: 1.45; }
@keyframes compression-spin { to { transform: rotate(360deg); } }
@media (max-width: 767px) {
  .compression-control-bar { flex-direction: column; align-items: stretch; gap: 14px; padding: 16px; }
  .compression-actions { gap: 8px; }
  .compression-actions > .compression-button:first-child { flex: 1; }
  .target-summary { grid-template-columns: 1fr; }
}
@media (max-width: 639px) {
  .compression-tool .compression-heading h1 { font-size: 34px; line-height: 1.15; }
  .compression-tool .compression-heading p { font-size: 14px; }
  .compression-preview { padding: 14px; }
  .compression-file-row .compression-file-action { min-height: 44px; }
}
@media (max-width: 359px) {
  .target-amount { width: 100%; }
  .target-select { width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  .compression-breadcrumb a, .compression-button { transition: none; }
  .compression-status-spinner { animation: none !important; }
}
</style>
