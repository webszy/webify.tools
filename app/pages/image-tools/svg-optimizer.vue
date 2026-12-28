<script setup lang="ts">
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import { formatImageBytes } from '~/processing/image-compression/image'
import {
  SVG_MAX_BYTES,
  SvgOptimizeError,
  defaultSvgOptimizeOptions as defaults,
  optimizedSvgFilename,
  svgPrecisionOptions,
  svgSizeReport,
  utf8Bytes,
  type SvgOptimizeErrorCode,
  type SvgOptimizeOptions,
  type SvgPrecision,
} from '~/processing/svg/measure'
import type { SvgWindow } from '~/processing/svg/optimize'
import { SvgOptimizeProcessor } from '~/processing/svg/processor'

definePageMeta({ layout: 'default' })

const { t, htmlLang, localePath } = useI18n()
const { mode, isAgentMode } = useAgentMode()
const route = useRoute()
const tool = useLocalizedTool('svg-optimizer')
const category = useCategoryCopy('image-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
if (!isAgentMode.value) useBreadcrumbStructuredData(() => [
  { name: category.value.name, path: localePath('/image-tools') },
  { name: tool.value.name, path: route.path },
])

// SVG source is untrusted. Preview URLs are image-context blobs of sanitized
// markup. Code view is a text node. Do not assign source to innerHTML, v-html,
// object, embed, iframe, or an inline SVG.
const CODE_DISPLAY_LIMIT = 512 * 1024
const errorKeys: Record<SvgOptimizeErrorCode, string> = {
  'too-large': 'pages.svg.tooLarge',
  unreadable: 'pages.svg.unreadable',
  'unsupported-xml': 'pages.svg.unsupportedXml',
  invalid: 'pages.svg.invalid',
  unsafe: 'pages.svg.unsafe',
  'optimize-failed': 'pages.svg.optimizeFailed',
}

type SourceMode = 'original' | 'optimized'
type ViewMode = 'preview' | 'code'
type Optimization = { id: number, revision: number, options: SvgOptimizeOptions }
type SvgOptimizationResult = {
  task: Optimization
  originalSize: number
  optimizedSize: number
  /** Negative when the optimized file is larger than the original. */
  savedBytes: number
  /** Fraction removed. Negative when the output grows. */
  reductionRatio: number
  code: string
  /** Page-owned image-context URL of the optimized SVG. */
  previewUrl: string
}

const file = shallowRef<File | null>(null)
const sourceText = ref('')
const sourceReady = ref(false)
const codeTooLarge = ref(false)
const previewUrl = ref('')
const result = shallowRef<SvgOptimizationResult | null>(null)
const sourceMode = ref<SourceMode>('original')
const viewMode = ref<ViewMode>('preview')
const checkerboard = ref(false)
const precision = ref<SvgPrecision>(defaults.precision)
const multipass = ref(defaults.multipass)
const removeMetadata = ref(defaults.removeMetadata)
const removeComments = ref(defaults.removeComments)
const mounted = ref(false)
const inputRevision = ref(0)
const sourceRevision = ref<number>()
const execution = shallowRef<Optimization>()
const markupChanged = ref(false)
const cancelled = ref(false)
const reading = ref(false)
const processing = ref(false)
const error = ref('')
const copyNotice = ref('')
const replaceInput = useTemplateRef<HTMLInputElement>('replaceInput')
let generation = 0
let suspendSettings = false
let preparedMarkup = ''
let originalPreviewUrl = ''
let downloadUrl = ''
let downloadTimer: ReturnType<typeof setTimeout> | undefined
let copyTimer: ReturnType<typeof setTimeout> | undefined
let svgModule: Promise<typeof import('~/processing/svg/optimize')> | undefined
let activeController: AbortController | undefined
const processor = new SvgOptimizeProcessor()

const busy = computed(() => reading.value || processing.value)
const currentSource = computed(() => sourceReady.value && sourceRevision.value === inputRevision.value)
const agentError = computed<AgentErrorCode | undefined>(() => {
  if (!error.value) return
  if (error.value === 'pages.svg.downloadFailed') return 'download_start_failed'
  if (error.value === 'pages.svg.unsupported') return 'unsupported_format'
  if (error.value === errorKeys.unreadable) return 'input_read_failed'
  if (currentSource.value) return 'processing_failed'
  return 'invalid_input'
})
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (reading.value) return 'reading'
  if (agentError.value) return 'error'
  if (cancelled.value) return 'cancelled'
  if (!file.value) return 'idle'
  if (processing.value) return 'processing'
  const task = result.value?.task
  if (!currentSource.value || !task || task !== execution.value || task.revision !== inputRevision.value) return 'stale'
  const applied = task.options
  return applied.precision === precision.value && applied.multipass === multipass.value
    && applied.removeMetadata === removeMetadata.value && applied.removeComments === removeComments.value ? 'completed' : 'stale'
})
const current = computed(() => agentState.value === 'completed')
const canExport = computed(() => isAgentMode.value ? current.value : result.value != null && !busy.value)
const resultBinding = computed(() => {
  const output = result.value
  if (!current.value || !output) return {}
  const { task, savedBytes } = output
  return {
    'data-agent-input-revision': task.revision,
    'data-agent-execution-id': task.id,
    'data-agent-applied-precision': task.options.precision,
    'data-agent-applied-multipass': task.options.multipass,
    'data-agent-applied-remove-metadata': task.options.removeMetadata,
    'data-agent-applied-remove-comments': task.options.removeComments,
    'data-agent-input-bytes': output.originalSize,
    'data-agent-output-bytes': output.optimizedSize,
    'data-agent-saved-bytes': savedBytes,
    'data-agent-outcome': savedBytes > 0 ? 'smaller' : savedBytes < 0 ? 'larger' : 'same_size',
  }
})
const optimizedCodeTooLarge = computed(() => {
  const code = result.value?.code
  return code != null && utf8Bytes(code) > CODE_DISPLAY_LIMIT
})
const activePreviewUrl = computed(() => sourceMode.value === 'optimized' ? (result.value?.previewUrl ?? '') : previewUrl.value)
const activeCode = computed(() => {
  if (sourceMode.value === 'optimized') return optimizedCodeTooLarge.value ? '' : (result.value?.code ?? '')
  return sourceReady.value && !codeTooLarge.value ? sourceText.value : ''
})
const showCode = computed(() => sourceMode.value === 'optimized' ? activeCode.value !== '' : sourceReady.value && !codeTooLarge.value)
const showChecker = computed(() => checkerboard.value && viewMode.value === 'preview' && activePreviewUrl.value !== '')
const previewAlt = computed(() => {
  const name = file.value?.name ?? ''
  return sourceMode.value === 'optimized'
    ? t('pages.svg.previewOptimized', { name })
    : t('pages.svg.previewOf', { name })
})

function isSvgFile(selected: File) {
  return selected.name.toLowerCase().endsWith('.svg') || selected.type.toLowerCase() === 'image/svg+xml'
}

function formatSignedBytes(bytes: number) {
  const formatted = formatImageBytes(Math.abs(bytes))
  return bytes < 0 ? `-${formatted}` : formatted
}

function formatReduction(ratio: number) {
  return new Intl.NumberFormat(htmlLang.value, {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'negative',
  }).format(ratio)
}

// The page owns an optimized preview URL when a later pass assigns one.
watch(result, (current, _previous, onCleanup) => {
  const url = current?.previewUrl
  if (!url) return
  onCleanup(() => URL.revokeObjectURL(url))
})

function resetOptions() {
  sourceMode.value = 'original'
  viewMode.value = 'preview'
  precision.value = defaults.precision
  multipass.value = defaults.multipass
  removeMetadata.value = defaults.removeMetadata
  removeComments.value = defaults.removeComments
  result.value = null
  processing.value = false
}

function currentOptions(): SvgOptimizeOptions {
  return {
    precision: precision.value,
    multipass: multipass.value,
    removeMetadata: removeMetadata.value,
    removeComments: removeComments.value,
  }
}

function loadSvgModule() {
  svgModule ??= import('~/processing/svg/optimize').catch((cause) => {
    svgModule = undefined
    throw cause
  })
  return svgModule
}

function svgWindow() {
  return window as unknown as SvgWindow
}

function errorKey(cause: unknown, fallback: SvgOptimizeErrorCode) {
  return errorKeys[cause instanceof SvgOptimizeError ? cause.code : fallback]
}

function releaseDownload() {
  clearTimeout(downloadTimer)
  if (downloadUrl) URL.revokeObjectURL(downloadUrl)
  downloadUrl = ''
}

function clearCopyNotice() {
  clearTimeout(copyTimer)
  copyNotice.value = ''
}

function setOriginalPreview(markup: string) {
  const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }))
  const previous = originalPreviewUrl
  originalPreviewUrl = url
  previewUrl.value = url
  if (previous) URL.revokeObjectURL(previous)
}

function clearOriginalPreview() {
  if (originalPreviewUrl) URL.revokeObjectURL(originalPreviewUrl)
  originalPreviewUrl = ''
  previewUrl.value = ''
}

async function optimizeCurrent(markup: string, originalSize: number, token: number, signal: AbortSignal) {
  const task = { id: (execution.value?.id ?? 0) + 1, revision: inputRevision.value, options: currentOptions() }
  execution.value = task
  cancelled.value = false
  processing.value = true
  await nextTick()
  if (token !== generation) return
  const code = await processor.process({ markup, options: task.options }, { signal })
  if (token !== generation) return
  const report = svgSizeReport(originalSize, utf8Bytes(code))
  const url = URL.createObjectURL(new Blob([code], { type: 'image/svg+xml' }))
  result.value = { ...report, task, code, previewUrl: url }
}

function startTask() {
  activeController?.abort()
  activeController = new AbortController()
  return activeController
}

function cancelOptimization() {
  generation += 1
  activeController?.abort()
  cancelled.value = true
  reading.value = false
  processing.value = false
  suspendSettings = false
}

function releaseSource() {
  file.value = null
  result.value = null
  sourceReady.value = false
  preparedMarkup = ''
  sourceText.value = ''
  clearOriginalPreview()
  clearCopyNotice()
  releaseDownload()
}

function beginSelection() {
  inputRevision.value++
  cancelled.value = false
  // Manual replacement retains the workspace until the next file is accepted.
  // An agent must never be able to retry, copy or download that previous input.
  if (isAgentMode.value) releaseSource()
}

async function loadSvg(selected: File) {
  beginSelection()
  const token = ++generation
  const controller = startTask()
  error.value = ''
  clearCopyNotice()
  reading.value = true
  processing.value = false
  let committed = false
  try {
    if (!import.meta.client) return
    if (selected.size > SVG_MAX_BYTES) throw new SvgOptimizeError('too-large')
    const raw = await selected.text()
    if (token !== generation) return
    const { sanitizeSvg } = await loadSvgModule()
    if (token !== generation) return
    const sanitized = sanitizeSvg(raw, svgWindow())
    if (token !== generation) return
    suspendSettings = true
    resetOptions()
    const tooLarge = selected.size > CODE_DISPLAY_LIMIT
    file.value = selected
    sourceText.value = tooLarge ? '' : raw
    codeTooLarge.value = tooLarge
    sourceReady.value = true
    sourceRevision.value = inputRevision.value
    markupChanged.value = sanitized !== raw
    preparedMarkup = sanitized
    setOriginalPreview(sanitized)
    committed = true
    reading.value = false
    await optimizeCurrent(sanitized, selected.size, token, controller.signal)
  }
  catch (cause) {
    if (token !== generation) return
    error.value = errorKey(cause, committed ? 'optimize-failed' : 'unreadable')
  }
  finally {
    if (token === generation) {
      reading.value = false
      processing.value = false
      suspendSettings = false
    }
  }
}

async function reoptimize() {
  const markup = preparedMarkup
  const originalSize = file.value?.size
  if (suspendSettings || !markup || originalSize == null || !import.meta.client) return
  const token = ++generation
  const controller = startTask()
  result.value = null
  error.value = ''
  clearCopyNotice()
  try {
    await optimizeCurrent(markup, originalSize, token, controller.signal)
  }
  catch (cause) {
    if (token !== generation) return
    result.value = null
    error.value = errorKey(cause, 'optimize-failed')
  }
  finally {
    if (token === generation) processing.value = false
  }
}

watch([precision, multipass, removeMetadata, removeComments], () => {
  if (!suspendSettings && preparedMarkup) void reoptimize()
}, { flush: 'sync' })

function onSelect(files: File[]) {
  const selected = files[0]
  if (selected) void loadSvg(selected)
}

function invalidSelection(selection: { code: 'type' | 'size' | 'count' }) {
  if (isAgentMode.value) cancelOptimization()
  beginSelection()
  error.value = selection.code === 'size' ? 'pages.svg.tooLarge' : 'pages.svg.unsupported'
}

function changeSvg() {
  replaceInput.value?.click()
}

function onReplace(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const selected = input.files?.[0]
  input.value = ''
  if (!selected) return
  if (!isSvgFile(selected)) {
    invalidSelection({ code: 'type' })
    return
  }
  void loadSvg(selected)
}

function downloadOptimized() {
  const current = result.value
  const currentFile = file.value
  if (!canExport.value || !current || !currentFile) return
  try {
    releaseDownload()
    downloadUrl = URL.createObjectURL(new Blob([current.code], { type: 'image/svg+xml' }))
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = optimizedSvgFilename(currentFile.name)
    document.body.append(link)
    try { link.click() }
    finally { link.remove() }
    downloadTimer = setTimeout(releaseDownload, 60_000)
  }
  catch {
    releaseDownload()
    error.value = 'pages.svg.downloadFailed'
  }
}

async function copyOptimized() {
  const current = result.value
  if (!canExport.value || !current) return
  error.value = ''
  clearCopyNotice()
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard')
    await navigator.clipboard.writeText(current.code)
    if (result.value !== current) return
    copyNotice.value = 'pages.svg.copied'
    copyTimer = setTimeout(() => { copyNotice.value = '' }, 2000)
  }
  catch {
    if (result.value !== current) return
    error.value = 'pages.svg.copyFailed'
  }
}

function dispose() {
  mounted.value = false
  generation += 1
  activeController?.abort()
  processor.dispose()
  releaseSource()
}

onMounted(() => { mounted.value = true })
useAgentDocument(dispose)
onBeforeUnmount(dispose)
</script>

<template>
  <div
    class="svg-tool"
    data-agent-tool="svg-optimizer"
    :data-agent-version="agentContractVersion"
    :data-agent-mode="mode"
    :data-agent-state="agentState"
    :data-agent-error="agentError"
    :data-agent-warning="currentSource && markupChanged ? 'input_markup_changed' : undefined"
    :data-agent-input-revision="inputRevision"
    :data-agent-input-type="currentSource ? 'image/svg+xml' : undefined"
    :data-agent-input-bytes="currentSource ? file?.size : undefined"
    :data-agent-execution-id="execution?.id ?? 0"
    :data-agent-execution-revision="execution?.revision"
    :data-agent-effective-precision="currentSource ? precision : undefined"
    :data-agent-effective-multipass="currentSource ? multipass : undefined"
    :data-agent-effective-remove-metadata="currentSource ? removeMetadata : undefined"
    :data-agent-effective-remove-comments="currentSource ? removeComments : undefined"
    v-bind="resultBinding"
  >
    <nav v-if="!isAgentMode" :aria-label="t('common.breadcrumb')" class="svg-breadcrumb">
      <NuxtLink :to="localePath('/image-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>
    <header class="svg-heading">
      <ToolsPageTitle><h1>{{ tool.name }}</h1></ToolsPageTitle>
      <AgentModeBar v-if="isAgentMode" />
      <p v-else>{{ t('pages.svg.lead') }}</p>
    </header>

    <div v-if="!file" class="svg-entry">
      <FilePicker
        :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
        accept=".svg,image/svg+xml"
        :max-file-size="SVG_MAX_BYTES"
        :primary-text="t('pages.svg.optimize')"
        :secondary-text="t('pages.svg.choose')"
        :detail-text="t('pages.svg.formats')"
        :trust-text="t('pages.svg.private')"
        :multiple="false"
        :local-only="true"
        :paste="true"
        @select="onSelect"
        @invalid="invalidSelection"
      />
      <p v-if="reading" class="svg-reading" role="status">{{ t('pages.svg.reading') }}</p>
      <p v-if="error" class="svg-error" role="alert">
        <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ t(error) }}
      </p>
    </div>

    <section v-else class="svg-workspace" :aria-label="t('pages.svg.workspace')" :aria-busy="busy">
      <div class="svg-preview-column">
        <div class="svg-file-row">
          <p class="svg-filename" translate="no" :title="file.name">{{ file.name }}</p>
          <button type="button" data-agent-id="replace" class="svg-button svg-button-quiet svg-change" @click="changeSvg">
            <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('pages.svg.change') }}
          </button>
          <input
            ref="replaceInput"
            data-agent-id="replace-input"
            class="svg-replace-input"
            type="file"
            hidden
            accept=".svg,image/svg+xml"
            @change="onReplace"
          >
        </div>

        <div class="svg-toolbar">
          <div class="svg-segments" role="radiogroup" :aria-label="t('pages.svg.compare')">
            <label class="svg-segment" :class="{ selected: sourceMode === 'original' }">
              <input v-model="sourceMode" class="sr-only" type="radio" name="svg-source" value="original" :disabled="processing">
              <span>{{ t('pages.svg.original') }}</span>
            </label>
            <label class="svg-segment" :class="{ selected: sourceMode === 'optimized' }">
              <input v-model="sourceMode" class="sr-only" type="radio" name="svg-source" value="optimized" :disabled="processing">
              <span>{{ t('pages.svg.optimized') }}</span>
            </label>
          </div>
          <div class="svg-segments" role="radiogroup" :aria-label="t('pages.svg.view')">
            <label class="svg-segment" :class="{ selected: viewMode === 'preview' }">
              <input v-model="viewMode" class="sr-only" type="radio" name="svg-view" value="preview" :disabled="processing">
              <span>{{ t('pages.svg.preview') }}</span>
            </label>
            <label class="svg-segment" :class="{ selected: viewMode === 'code' }">
              <input v-model="viewMode" class="sr-only" type="radio" name="svg-view" value="code" :disabled="processing">
              <span>{{ t('pages.svg.code') }}</span>
            </label>
          </div>
          <label class="svg-checker">
            <input v-model="checkerboard" type="checkbox" :disabled="processing">
            <span>{{ t('pages.svg.checkerboard') }}</span>
          </label>
        </div>

        <div class="svg-stage" :class="{ 'svg-stage-checker': showChecker }">
          <div v-if="viewMode === 'preview'" class="svg-stage-fill">
            <ImageLoader v-if="activePreviewUrl" :src="activePreviewUrl" :alt="previewAlt" fit="contain" />
            <div v-else class="svg-placeholder">
              <UIcon name="i-lucide-image" class="svg-placeholder-icon" aria-hidden="true" />
              <p>{{ t('pages.svg.optimizedPreviewPending') }}</p>
            </div>
          </div>
          <div v-else class="svg-stage-fill svg-stage-code">
            <pre v-if="showCode" class="svg-code" translate="no" spellcheck="false"><code>{{ activeCode }}</code></pre>
            <p v-else-if="sourceMode === 'original' && reading" class="svg-placeholder-copy">{{ t('pages.svg.reading') }}</p>
            <p v-else-if="sourceMode === 'original' && codeTooLarge" class="svg-placeholder-copy">{{ t('pages.svg.codeTooLarge') }}</p>
            <p v-else-if="sourceMode === 'optimized' && optimizedCodeTooLarge" class="svg-placeholder-copy">{{ t('pages.svg.codeTooLarge') }}</p>
            <p v-else-if="sourceMode === 'original'" class="svg-placeholder-copy">{{ t('pages.svg.unreadable') }}</p>
            <p v-else class="svg-placeholder-copy">{{ t('pages.svg.optimizedCodePending') }}</p>
          </div>
        </div>
        <p v-if="reading" class="svg-reading" role="status">{{ t('pages.svg.reading') }}</p>
        <p v-if="error" class="svg-error" role="alert">
          <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ t(error) }}
        </p>
      </div>

      <aside class="svg-panel">
        <section class="svg-section" aria-labelledby="svg-settings-heading">
          <h2 id="svg-settings-heading">{{ t('pages.svg.settings') }}</h2>
          <fieldset class="svg-settings" :disabled="busy">
            <legend class="sr-only">{{ t('pages.svg.settings') }}</legend>
            <div class="svg-precision">
              <p id="svg-precision-label">{{ t('pages.svg.precision') }}</p>
              <div class="svg-segments svg-precision-options" role="radiogroup" aria-labelledby="svg-precision-label">
                <label v-for="option in svgPrecisionOptions" :key="option" :data-agent-id="`precision-${option}`" class="svg-segment" :class="{ selected: precision === option }">
                  <input v-model="precision" :data-agent-id="`option-${option}`" class="sr-only" type="radio" name="svg-precision" :value="option">
                  <span>{{ option === 'preserve' ? t('pages.svg.preservePrecision') : option }}</span>
                </label>
              </div>
              <p class="svg-precision-hint">{{ t('pages.svg.precisionHint') }}</p>
            </div>

            <label class="svg-switch">
              <span class="svg-switch-copy">
                <span class="svg-switch-title">{{ t('pages.svg.multipass') }}</span>
                <span class="svg-switch-body">{{ t('pages.svg.multipassBody') }}</span>
              </span>
              <input v-model="multipass" data-agent-id="multipass" type="checkbox" role="switch">
            </label>

            <label class="svg-switch">
              <span class="svg-switch-copy">
                <span class="svg-switch-title">{{ t('pages.svg.removeMetadata') }}</span>
                <span class="svg-switch-body">{{ t('pages.svg.removeMetadataBody') }}</span>
              </span>
              <input v-model="removeMetadata" data-agent-id="remove-metadata" type="checkbox" role="switch" aria-describedby="svg-metadata-hint">
            </label>
            <p id="svg-metadata-hint" class="svg-hint">{{ t('pages.svg.metadataHint') }}</p>

            <label class="svg-switch">
              <span class="svg-switch-copy">
                <span class="svg-switch-title">{{ t('pages.svg.removeComments') }}</span>
                <span class="svg-switch-body">{{ t('pages.svg.removeCommentsBody') }}</span>
              </span>
              <input v-model="removeComments" data-agent-id="remove-comments" type="checkbox" role="switch">
            </label>
          </fieldset>
        </section>

        <section class="svg-section" aria-labelledby="svg-results-heading">
          <h2 id="svg-results-heading">{{ t('pages.svg.results') }}</h2>
          <p class="svg-processing" :class="{ 'svg-processing-hidden': !processing }" role="status" aria-live="polite">
            <UIcon v-if="processing" name="i-lucide-loader-circle" class="svg-spinner" aria-hidden="true" />
            {{ processing ? t('pages.svg.processing') : '' }}
          </p>
          <dl :data-agent-id="current ? 'result' : undefined" v-bind="resultBinding" class="svg-metrics">
            <div>
              <dt>{{ t('pages.svg.originalSize') }}</dt>
              <dd>{{ result ? formatImageBytes(result.originalSize) : '—' }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.svg.optimizedSize') }}</dt>
              <dd>{{ result ? formatImageBytes(result.optimizedSize) : '—' }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.svg.savedSize') }}</dt>
              <dd>{{ result ? formatSignedBytes(result.savedBytes) : '—' }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.svg.reduction') }}</dt>
              <dd>{{ result ? formatReduction(result.reductionRatio) : '—' }}</dd>
            </div>
          </dl>
          <div class="svg-actions">
            <button v-if="processing" type="button" data-agent-id="cancel" class="svg-button svg-button-quiet svg-button-line" @click="cancelOptimization">
              {{ t('common.cancel') }}
            </button>
            <button v-else-if="!result" type="button" data-agent-id="retry" class="svg-button svg-button-primary" :disabled="busy" @click="reoptimize">
              {{ t('pages.svg.optimize') }}
            </button>
            <button type="button" :data-agent-id="current ? 'download' : undefined" v-bind="resultBinding" class="svg-button svg-button-primary" :disabled="!canExport" @click="downloadOptimized">
              <UIcon name="i-lucide-download" aria-hidden="true" />{{ t('pages.svg.download') }}
            </button>
            <button type="button" class="svg-button svg-button-quiet svg-button-line" :disabled="!canExport" @click="copyOptimized">
              <UIcon name="i-lucide-copy" aria-hidden="true" />{{ t('pages.svg.copy') }}
            </button>
            <p v-if="copyNotice" class="svg-reading" role="status">{{ t(copyNotice) }}</p>
          </div>
        </section>
      </aside>
    </section>
    <ToolsFacts v-if="!isAgentMode" id="svg-optimizer" />
    <ToolsGuide v-if="!isAgentMode" id="svg-optimizer" />
  </div>
</template>

<style scoped>
.svg-tool { width: 100%; min-width: 0; container-type: inline-size; }
.svg-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.svg-breadcrumb a { transition: color 180ms ease; }
.svg-breadcrumb a:hover { color: var(--color-primary); }
.svg-breadcrumb > .iconify { width: 13px; height: 13px; }
.svg-heading { margin-bottom: 28px; }
.svg-tool .svg-heading h1 { margin: 0 0 12px; color: var(--color-on-surface); font-size: 42px; line-height: 1.12; font-weight: 700; letter-spacing: -.035em; overflow-wrap: anywhere; }
.svg-tool .svg-heading p { margin: 0; color: var(--color-secondary); font-size: 15px; line-height: 1.6; }
.svg-entry { width: 100%; max-width: 960px; margin-inline: auto; }
.svg-entry :deep(.file-picker-well) { min-height: clamp(280px, 42vw, 420px); padding: 48px 28px; }
.svg-entry :deep(.file-picker-primary) { font-size: 22px; font-weight: 650; line-height: 1.3; letter-spacing: -.02em; }
.svg-tool .svg-reading { margin: 12px 0 0; color: var(--color-secondary); font-size: 13px; line-height: 20px; }
.svg-entry .svg-reading { text-align: center; }
.svg-tool .svg-error { display: flex; align-items: flex-start; gap: 7px; margin: 14px 0 0; color: var(--color-error); font-size: 13px; line-height: 20px; }
.svg-entry .svg-error { justify-content: center; text-align: center; }
.svg-error .iconify { flex-shrink: 0; width: 16px; height: 16px; margin-top: 2px; }

.svg-workspace { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: 20px; min-width: 0; }
.svg-preview-column, .svg-panel, .svg-section { min-width: 0; }
.svg-file-row { position: relative; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; min-width: 0; margin-bottom: 12px; }
.svg-filename { flex: 1 1 12rem; min-width: 0; margin: 0; overflow: hidden; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.svg-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
.svg-segments { display: flex; flex: 1 1 180px; gap: 3px; min-width: 0; padding: 3px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 10px; background: #f7f8fa; }
.svg-segment { flex: 1; min-width: 0; }
.svg-segment > span { display: grid; place-items: center; min-height: 36px; padding: 6px 8px; border-radius: 8px; color: var(--color-secondary); font-size: 13px; font-weight: 500; line-height: 18px; text-align: center; white-space: nowrap; cursor: pointer; }
.svg-segment.selected > span { background: white; color: var(--color-primary); box-shadow: 0 1px 3px rgb(15 23 42 / 6%); }
.svg-segment:has(input:disabled) > span { cursor: default; }
.svg-segment:has(input:focus-visible) > span { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.svg-checker { display: inline-flex; align-items: center; gap: 8px; flex: 1 1 180px; min-height: 36px; min-width: 0; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 18px; cursor: pointer; }
.svg-checker input { width: 16px; height: 16px; flex-shrink: 0; accent-color: var(--color-primary-container); }
.svg-checker:has(input:focus-visible) { outline: 2px solid var(--color-primary-container); outline-offset: 2px; border-radius: 6px; }
.svg-checker:has(input:disabled) { cursor: default; opacity: .6; }

.svg-stage { height: clamp(240px, 72vw, 420px); min-width: 0; padding: 16px; overflow: hidden; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); border-radius: 18px; background: #f7f8fa; box-shadow: inset 0 1px 0 rgb(255 255 255 / 85%); }
.svg-stage-checker {
  background-color: #f7f8fa;
  background-image:
    linear-gradient(45deg, #e7e9ef 25%, transparent 25%),
    linear-gradient(-45deg, #e7e9ef 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #e7e9ef 75%),
    linear-gradient(-45deg, transparent 75%, #e7e9ef 75%);
  background-size: 20px 20px;
  background-position: 0 0, 0 10px, 10px -10px, -10px 0;
}
.svg-stage-fill { position: relative; height: 100%; min-width: 0; min-height: 0; }
.svg-stage-fill :deep(.image-loader) { position: absolute; inset: 0; height: 100%; --color-background: transparent; background: transparent; }
.svg-stage-code { overflow: auto; }
.svg-code { min-height: 100%; margin: 0; color: var(--color-on-surface); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 2; }
.svg-code code { font: inherit; }
.svg-placeholder, .svg-stage-code > .svg-placeholder-copy { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; height: 100%; margin: 0; padding: 24px; color: var(--color-secondary); font-size: 13px; line-height: 21px; text-align: center; }
.svg-placeholder-icon { width: 28px; height: 28px; color: color-mix(in srgb, var(--color-secondary) 40%, white); }
.svg-tool .svg-placeholder p { max-width: 240px; margin: 0; color: var(--color-secondary); font-size: 13px; line-height: 21px; }

.svg-panel { padding: 16px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 18px; background: white; box-shadow: 0 1px 5px rgb(15 23 42 / 3%); }
.svg-section + .svg-section { margin-top: 16px; padding-top: 16px; border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); }
.svg-tool .svg-panel h2 { margin: 0 0 12px; color: var(--color-on-surface); font-size: 16px; font-weight: 600; line-height: 24px; letter-spacing: -.01em; }
.svg-settings { min-width: 0; min-inline-size: 0; margin: 0; padding: 0; border: 0; }
.svg-settings:disabled { opacity: .6; }
.svg-precision-options { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); width: 100%; margin-top: 8px; }
.svg-precision-options .svg-segment:first-child { grid-column: 1 / -1; }
.svg-tool .svg-precision-hint { margin: 8px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.svg-tool .svg-precision > p { margin: 0; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; }
.svg-switch { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-top: 16px; cursor: pointer; }
.svg-switch-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.svg-switch-title { color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; }
.svg-switch-body { color: var(--color-secondary); font-size: 12px; font-weight: 400; line-height: 18px; }
.svg-switch input { position: relative; flex: 0 0 auto; width: 40px; height: 24px; margin-top: 2px; border: 0; border-radius: 99px; appearance: none; background: #e6e8ef; cursor: pointer; }
.svg-switch input::after { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: white; box-shadow: 0 1px 3px rgb(15 23 42 / 16%); transition: transform 180ms ease; }
.svg-switch input:checked { background: var(--color-primary-container); }
.svg-switch input:checked::after { transform: translateX(16px); }
.svg-switch input:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.svg-switch input:disabled { cursor: default; }
.svg-tool .svg-hint { margin: 6px 56px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.svg-tool .svg-processing { display: flex; align-items: center; gap: 7px; min-height: 20px; margin: 0 0 10px; color: var(--color-secondary); font-size: 13px; line-height: 20px; }
.svg-tool .svg-processing-hidden { position: absolute; width: 1px; height: 1px; min-height: 0; margin: 0; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.svg-spinner { width: 14px; height: 14px; animation: svg-spin 1s linear infinite; }
.svg-metrics { display: grid; gap: 8px; margin: 0; }
.svg-metrics div { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; align-items: baseline; }
.svg-metrics dt { min-width: 0; color: var(--color-secondary); font-size: 13px; line-height: 20px; }
.svg-metrics dd { margin: 0; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; font-variant-numeric: tabular-nums; text-align: right; }
.svg-actions { display: grid; gap: 8px; margin-top: 16px; }
.svg-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; width: 100%; min-width: 0; min-height: 40px; padding: 8px 12px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--color-secondary); font: inherit; font-size: 13px; font-weight: 500; line-height: 20px; white-space: normal; overflow-wrap: anywhere; text-align: center; cursor: pointer; }
.svg-button > .iconify { width: 16px; height: 16px; flex-shrink: 0; }
.svg-button-quiet:hover:not(:disabled) { color: var(--color-on-surface); background: var(--color-surface-container-low); }
.svg-button-line { border-color: color-mix(in srgb, var(--color-outline-variant) 70%, transparent); background: white; }
.svg-button-primary { color: white; background: var(--color-primary-container); box-shadow: 0 1px 2px rgb(79 70 229 / 10%); }
.svg-button-primary:hover:not(:disabled) { background: var(--color-primary); }
.svg-button:disabled { cursor: default; }
.svg-button-primary:disabled { color: color-mix(in srgb, var(--color-primary-container) 55%, white); background: color-mix(in srgb, var(--color-primary-container) 28%, white); box-shadow: none; }
.svg-button-line:disabled { opacity: .55; }
.svg-change { width: auto; flex: 0 0 auto; min-height: 36px; padding: 6px 8px; font-size: 12px; }
.svg-button:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.svg-replace-input { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

@media (hover: hover) and (pointer: fine) {
  .svg-segment:hover > span { color: var(--color-on-surface); }
}
@container (min-width: 1000px) {
  .svg-workspace { grid-template-columns: minmax(0, 65fr) minmax(320px, 35fr); gap: 24px; }
  .svg-stage { height: clamp(360px, calc(100svh - 380px), 640px); border-radius: 20px; }
  .svg-panel { padding: 20px; border-radius: 20px; }
  .svg-checker { flex: 0 1 auto; }
}
@media (max-width: 639px) {
  .svg-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .svg-tool .svg-heading h1 { font-size: 34px; line-height: 1.15; }
  .svg-tool .svg-heading p { font-size: 14px; }
  .svg-entry :deep(.file-picker-well) { min-height: 240px; padding: 32px 16px; }
  .svg-entry :deep(.file-picker-primary) { font-size: 18px; }
  .svg-segment > span, .svg-button, .svg-checker, .svg-switch { min-height: 44px; }
  .svg-change { min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  .svg-breadcrumb a, .svg-button, .svg-switch input::after { transition: none; }
  .svg-spinner { animation: none; }
}
@keyframes svg-spin { to { transform: rotate(360deg); } }
</style>
