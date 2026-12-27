<script setup lang="ts">
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import { formatImageBytes } from '~/processing/image-compression/image'
import { ProcessingError } from '~/processing/errors'
import { PDF_UNREADABLE_MESSAGE, readPdfInfo } from '~/processing/pdf/info'
import { SplitPdfProcessor } from '~/processing/split-pdf/processor'
import { everyPageGroups, parsePageRanges } from '~/processing/split-pdf/ranges'
import type { ProcessingProgress } from '~/processing/types'

definePageMeta({ layout: 'default' })
const { t, tp, localePath } = useI18n()
const { mode: documentMode, isAgentMode } = useAgentMode()
const tool = useLocalizedTool('split-pdf')
const category = useCategoryCopy('document-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
if (!isAgentMode.value) {
  useBreadcrumbStructuredData(() => [
    { name: t('common.home'), path: localePath('/') },
    { name: category.value.name, path: localePath('/document-tools') },
    { name: tool.value.name, path: localePath('/document-tools/split-pdf') },
  ])
}
const userMessage = useUserMessage()

interface SplitRow {
  name: string
  pageLabel: string
  pages: string
  pageCount: number
  size: number
  url: string
}

const file = shallowRef<File | null>(null)
const mounted = ref(false)
const inputRevision = ref(0)
const executionId = ref(0)
const cancelled = ref(false)
const inputError = ref<AgentErrorCode>()
const execution = shallowRef<{ revision: number, id: number, mode: 'every' | 'ranges', groups: string }>()
const pageCount = ref<number | null>(null)
const reading = ref(false)
const readError = ref('')
const mode = ref<'every' | 'ranges'>('every')
const rangeInput = ref('')
const outputs = shallowRef<SplitRow[]>([])
const processing = ref(false)
const progress = ref<ProcessingProgress>({ value: 0 })
const actionError = ref('')
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const rangeId = useId()
const splitter = new SplitPdfProcessor()
let controller: AbortController | undefined
let generation = 0
let applyingOptions = false

const parsed = computed(() => pageCount.value ? parsePageRanges(rangeInput.value, pageCount.value) : { ok: false as const, message: '' })
const plan = computed(() => {
  if (!pageCount.value) return { count: 0, message: '', error: '' }
  if (mode.value === 'every') {
    const count = pageCount.value
    return { count, message: t('pages.split.willCreate', { count: tp('common.pdfFileCount', count) }), error: '' }
  }
  if (!rangeInput.value.trim()) return { count: 0, message: '', error: '' }
  if (!parsed.value.ok) return { count: 0, message: '', error: parsed.value.message }
  const count = parsed.value.groups.length
  return { count, message: t('pages.split.willCreateRanges', { count: tp('common.pdfFileCount', count) }), error: '' }
})
const canSplit = computed(() => !!file.value && !!pageCount.value && !reading.value && !processing.value && !readError.value && plan.value.count > 0)
const sourceMeta = computed(() => {
  if (!file.value || pageCount.value == null) return ''
  return t('pages.split.source', { pages: tp('common.pageCount', pageCount.value), size: formatImageBytes(file.value.size) })
})
const resultCount = computed(() => tp('common.pdfFileCount', outputs.value.length))
const showProgress = computed(() => processing.value && progress.value.stage === 'creating' && progress.value.value > 0 && progress.value.value < 1)

function groupLabel(pages: readonly number[]) {
  return pages.length === 1 ? String(pages[0]) : `${pages[0]}-${pages[pages.length - 1]}`
}

// Only publish parsed numeric ranges. The source text and file stay local.
const effectiveGroups = computed(() => {
  if (!pageCount.value) return undefined
  if (mode.value === 'every') return 'every'
  return parsed.value.ok ? parsed.value.groups.map(groupLabel).join(',') : undefined
})
const validResult = computed(() => {
  const task = execution.value
  return !!task && task.revision === inputRevision.value && task.id === executionId.value
    && task.mode === mode.value && task.groups === effectiveGroups.value && outputs.value.length === plan.value.count && canSplit.value
})
const agentError = computed<AgentErrorCode | undefined>(() => {
  if (inputError.value) return inputError.value
  if (plan.value.error) return 'invalid_input'
  if (actionError.value) return 'processing_failed'
  return undefined
})
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (reading.value) return 'reading'
  if (agentError.value) return 'error'
  if (processing.value) return 'processing'
  if (cancelled.value) return 'cancelled'
  if (validResult.value) return 'completed'
  return pageCount.value ? 'ready' : 'idle'
})
const resultBinding = computed(() => {
  const task = execution.value
  if (!task || !validResult.value) return {}
  return {
    'data-agent-input-revision': task.revision,
    'data-agent-execution-id': task.id,
    'data-agent-applied-mode': task.mode,
    'data-agent-applied-groups': task.groups,
    'data-agent-page-count': pageCount.value,
    'data-agent-output-count': outputs.value.length,
    'data-agent-output-bytes': outputs.value.reduce((total, row) => total + row.size, 0),
    'data-agent-outcome': 'split',
  }
})

function guardDownload(event: MouseEvent, index: number) {
  const link = event.currentTarget
  if (!validResult.value || !(link instanceof HTMLAnchorElement) || link.href !== outputs.value[index]?.url) event.preventDefault()
}

function messageFor(cause: unknown, fallback: string) {
  if (cause instanceof ProcessingError && cause.code !== 'cancelled' && cause.message && cause.message !== cause.code) return cause.message
  return fallback
}

function resultMeta(row: SplitRow) {
  // Use the normalized, language-independent source range in Agent Mode.
  const label = isAgentMode.value ? row.pages : row.pageLabel
  return t('pages.split.resultMeta', { label, pages: tp('common.pageCount', row.pageCount), size: formatImageBytes(row.size) })
}

function clearOutputs() {
  execution.value = undefined
  for (const row of outputs.value) URL.revokeObjectURL(row.url)
  outputs.value = []
}

function releasePage() {
  mounted.value = false
  reset()
  splitter.dispose()
}

function reset() {
  inputRevision.value++
  inputError.value = undefined
  cancelled.value = false
  generation += 1
  controller?.abort()
  controller = undefined
  clearOutputs()
  applyingOptions = true
  rangeInput.value = ''
  mode.value = 'every'
  applyingOptions = false
  file.value = null
  pageCount.value = null
  readError.value = ''
  reading.value = false
  processing.value = false
  actionError.value = ''
  progress.value = { value: 0 }
}

watch([mode, rangeInput], () => {
  if (applyingOptions) return
  cancelled.value = false
  clearOutputs()
  actionError.value = ''
  if (!processing.value) return
  generation += 1
  controller?.abort()
  controller = undefined
  processing.value = false
  progress.value = { value: 0 }
}, { flush: 'sync' })

async function replacePdf() {
  reset()
  await nextTick()
  pickerArea.value?.querySelector('button')?.focus()
}

function rejectSelection({ code }: { code: 'type' | 'size' | 'count' }) {
  reset()
  inputError.value = code === 'type' ? 'unsupported_format' : 'invalid_input'
}

async function selectPdf(files: File[]) {
  const selected = files[0]
  if (!selected) return
  reset()
  const token = generation
  const current = new AbortController()
  controller = current
  file.value = selected
  reading.value = true
  try {
    const info = await readPdfInfo(selected, current.signal)
    if (token !== generation || current.signal.aborted) return
    pageCount.value = info.pageCount
  }
  catch (cause) {
    if (token !== generation || current.signal.aborted) return
    inputError.value = cause instanceof ProcessingError && cause.code === 'unsupported-format' ? 'unsupported_format'
      : cause instanceof ProcessingError && cause.code === 'invalid-input' ? 'invalid_input' : 'input_read_failed'
    readError.value = messageFor(cause, PDF_UNREADABLE_MESSAGE)
  }
  finally {
    if (token === generation) {
      reading.value = false
      if (controller === current) controller = undefined
    }
  }
}

async function runSplit() {
  if (!canSplit.value || !file.value || !pageCount.value) return
  const groups = mode.value === 'every' ? everyPageGroups(pageCount.value) : parsed.value.ok ? parsed.value.groups : null
  if (!groups?.length || !effectiveGroups.value) return
  const token = ++generation
  controller?.abort()
  const current = new AbortController()
  controller = current
  clearOutputs()
  cancelled.value = false
  execution.value = { revision: inputRevision.value, id: ++executionId.value, mode: mode.value, groups: effectiveGroups.value }
  actionError.value = ''
  progress.value = { value: 0, stage: 'reading', message: 'Reading PDF…' }
  processing.value = true
  try {
    const output = await splitter.process({ file: file.value, pageCount: pageCount.value, groups }, {
      signal: current.signal,
      onProgress: (value) => { if (token === generation && !current.signal.aborted) progress.value = value },
    })
    if (token !== generation || current.signal.aborted) return
    const rows: SplitRow[] = []
    try {
      for (const [index, part] of output.files.entries()) {
        const pages = groups[index]!
        const blob = new Blob([new Uint8Array(part.bytes)], { type: 'application/pdf' })
        rows.push({ name: part.name, pageLabel: part.pageLabel, pages: groupLabel(pages), pageCount: part.pageCount, size: blob.size, url: URL.createObjectURL(blob) })
      }
    }
    catch (cause) {
      for (const row of rows) URL.revokeObjectURL(row.url)
      throw cause
    }
    if (token !== generation || current.signal.aborted) {
      for (const row of rows) URL.revokeObjectURL(row.url)
      return
    }
    outputs.value = rows
  }
  catch (cause) {
    if (token !== generation) return
    if (cause instanceof ProcessingError && cause.code === 'cancelled') return
    actionError.value = messageFor(cause, 'Unable to split this PDF.')
  }
  finally {
    if (token === generation) {
      processing.value = false
      if (controller === current) controller = undefined
    }
  }
}

function cancelSplit() {
  if (!processing.value && !controller) return
  cancelled.value = true
  generation += 1
  controller?.abort()
  controller = undefined
  processing.value = false
  progress.value = { value: 0 }
  clearOutputs()
}

onMounted(() => { mounted.value = true })
useAgentDocument(releasePage)
onBeforeUnmount(releasePage)
</script>

<template>
  <div
    class="split-tool" data-agent-tool="split-pdf"
    :data-agent-version="agentContractVersion" :data-agent-mode="documentMode"
    :data-agent-state="agentState" :data-agent-error="agentError"
    :data-agent-input-revision="inputRevision" :data-agent-execution-id="executionId"
    :data-agent-execution-revision="execution?.revision"
    :data-agent-input-type="pageCount ? 'application/pdf' : undefined"
    :data-agent-input-bytes="pageCount ? file?.size : undefined" :data-agent-page-count="pageCount"
    :data-agent-effective-mode="mode" :data-agent-effective-groups="effectiveGroups" :data-agent-planned-count="plan.count"
    v-bind="resultBinding"
  >
    <nav v-if="!isAgentMode" :aria-label="t('common.breadcrumb')" class="split-breadcrumb">
      <NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <NuxtLink :to="localePath('/document-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>
    <header class="split-heading">
      <ToolsPageTitle><h1>{{ tool.name }}</h1></ToolsPageTitle>
      <AgentModeBar v-if="isAgentMode" />
      <p v-else>{{ tool.description }}</p>
    </header>

    <div v-if="!file" ref="pickerArea" class="split-entry">
      <FilePicker
        :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
        accept="application/pdf,.pdf"
        :primary-text="t('pages.split.drop')"
        :multiple="false"
        local-only
        @select="selectPdf"
        @invalid="rejectSelection"
      />
    </div>

    <div v-else class="split-workspace" :aria-busy="reading || processing">
      <div class="split-source">
        <div class="split-source-row">
          <UIcon name="i-lucide-file-text" class="split-doc" aria-hidden="true" />
          <p class="split-filename" :title="file.name">{{ file.name }}</p>
          <button type="button" class="split-replace" data-agent-id="replace" @click="replacePdf">
            <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('common.replace') }}
          </button>
        </div>
        <p v-if="sourceMeta" class="split-meta">{{ sourceMeta }}</p>
        <p v-else-if="readError" class="split-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(readError) }}</p>
        <p v-else class="split-status" role="status">{{ t('common.readingPdf') }}</p>
      </div>

      <form v-if="pageCount" class="split-options" @submit.prevent="runSplit">
        <h2>{{ t('pages.split.options') }}</h2>
        <div class="split-segmented" role="radiogroup" :aria-label="t('pages.split.mode')">
          <label data-agent-id="mode-every" :class="{ selected: mode === 'every' }">
            <input v-model="mode" data-agent-id="option-every" class="sr-only" type="radio" name="split-mode" value="every">
            {{ t('pages.split.every') }}
          </label>
          <label data-agent-id="mode-ranges" :class="{ selected: mode === 'ranges' }">
            <input v-model="mode" data-agent-id="option-ranges" class="sr-only" type="radio" name="split-mode" value="ranges">
            {{ t('pages.split.ranges') }}
          </label>
        </div>

        <div v-if="mode === 'ranges'" class="split-range">
          <label :for="rangeId">{{ t('pages.split.pageRanges') }}</label>
          <input
            :id="rangeId"
            v-model="rangeInput"
            data-agent-id="groups"
            type="text"
            inputmode="text"
            autocomplete="off"
            spellcheck="false"
            :placeholder="t('pages.split.placeholder')"
            :aria-invalid="plan.error ? true : undefined"
            :aria-describedby="plan.error ? `${rangeId}-error ${rangeId}-help` : `${rangeId}-help`"
          >
          <p :id="`${rangeId}-help`" class="split-help">{{ t('pages.split.help') }}</p>
          <p v-if="plan.error" :id="`${rangeId}-error`" class="split-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(plan.error) }}</p>
        </div>

        <p v-if="plan.message" class="split-plan">{{ plan.message }}</p>
        <div class="split-actions">
          <button type="submit" data-agent-id="submit" class="split-primary" :disabled="!canSplit" :aria-busy="processing">{{ processing ? t('pages.split.splitting') : t('pages.split.split') }}</button>
          <button v-if="processing" type="button" data-agent-id="cancel" class="split-quiet" @click="cancelSplit">{{ t('common.cancel') }}</button>
        </div>
        <p v-if="processing" class="split-status" role="status">{{ progress.message ? userMessage(progress.message) : t('pages.split.splitting') }}</p>
        <div v-if="showProgress" class="split-progress" aria-hidden="true"><span :style="{ transform: `scaleX(${progress.value})` }" /></div>
        <p v-if="actionError" class="split-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(actionError) }}</p>
      </form>

      <section v-if="validResult" data-agent-id="result" v-bind="resultBinding" class="split-results" :aria-label="t('pages.split.results')">
        <div class="split-results-header">
          <h2>{{ t('pages.split.completeTitle') }}</h2>
          <p>{{ resultCount }}</p>
        </div>
        <p class="sr-only" role="status">{{ t('pages.split.complete', { count: resultCount }) }}</p>
        <ul>
          <li v-for="(row, index) in outputs" :key="row.url">
            <div class="split-result-copy">
              <p class="split-result-name" :title="row.name">{{ row.name }}</p>
              <p class="split-result-meta">{{ resultMeta(row) }}</p>
            </div>
            <a
              class="split-download" :href="row.url" :download="row.name" :aria-label="t('pages.split.download', { name: row.name })"
              :data-agent-id="`download-${index + 1}`" v-bind="resultBinding" :data-agent-position="index + 1"
              :data-agent-member-pages="row.pages" :data-agent-member-bytes="row.size" @click="guardDownload($event, index)"
            >
              <UIcon name="i-lucide-download" aria-hidden="true" />{{ t('common.download') }}
            </a>
          </li>
        </ul>
      </section>
    </div>
    <ToolsFacts v-if="!isAgentMode" id="split-pdf" />
    <ToolsGuide v-if="!isAgentMode" id="split-pdf" />
  </div>
</template>

<style scoped>
.split-tool { width: 100%; }
.split-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.split-breadcrumb a { color: inherit; text-decoration: none; transition: color 180ms ease; }
.split-breadcrumb a:hover { color: var(--color-primary); }
.split-breadcrumb :deep(svg), .split-breadcrumb .iconify { width: 13px; height: 13px; }
.split-heading { margin-bottom: 28px; }
.split-tool .split-heading h1 { margin: 0 0 12px; color: var(--color-on-surface); font-size: 42px; line-height: 1.12; font-weight: 700; letter-spacing: -.035em; }
.split-tool .split-heading p { margin: 0; color: var(--color-secondary); font-size: 15px; line-height: 1.6; }
.split-entry, .split-workspace { width: 100%; max-width: 960px; margin-inline: auto; }
.split-source, .split-options, .split-results { border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 16px; background: white; box-shadow: 0 1px 2px rgb(11 28 48 / 5%); }
.split-source { padding: 14px 16px; }
.split-source-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
.split-doc { flex: 0 0 auto; width: 18px; height: 18px; color: var(--color-primary-container); }
.split-tool .split-filename, .split-tool .split-meta, .split-tool .split-status, .split-tool .split-plan, .split-tool .split-help, .split-tool .split-result-name, .split-tool .split-result-meta, .split-tool .split-results-header p { margin: 0; }
.split-filename { flex: 1 1 auto; min-width: 0; overflow: hidden; color: var(--color-on-surface); font-size: 14px; font-weight: 550; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.split-replace, .split-primary, .split-quiet, .split-download { display: inline-flex; align-items: center; justify-content: center; gap: 7px; border: 0; border-radius: 10px; background: transparent; font: inherit; font-size: 13px; font-weight: 550; line-height: 20px; text-decoration: none; }
.split-replace { flex: 0 0 auto; min-height: 36px; padding: 6px 8px; color: var(--color-secondary); }
.split-replace :deep(svg), .split-replace .iconify, .split-download :deep(svg), .split-download .iconify { width: 16px; height: 16px; }
.split-replace:hover { background: var(--color-surface-container-low); color: var(--color-on-surface); }
.split-meta, .split-status, .split-help, .split-plan { color: var(--color-secondary); font-size: 13px; line-height: 20px; }
.split-meta { margin-top: 4px; font-variant-numeric: tabular-nums; }
.split-status { margin-top: 8px; }
.split-options { display: flex; flex-direction: column; gap: 14px; margin-top: 16px; padding: 18px 18px 16px; }
.split-tool .split-options h2, .split-tool .split-results-header h2 { margin: 0; color: var(--color-on-surface); font-size: 16px; font-weight: 600; line-height: 24px; letter-spacing: -.01em; }
.split-segmented { display: flex; gap: 3px; width: 100%; padding: 4px; border: 1px solid rgb(15 23 42 / 4%); border-radius: 12px; background: color-mix(in srgb, var(--color-background) 65%, #e8eaf0); }
.split-segmented label { display: grid; place-items: center; flex: 1; min-width: 0; min-height: 36px; padding: 6px 8px; border-radius: 8px; color: var(--color-secondary); font-size: 13px; font-weight: 550; line-height: 20px; text-align: center; white-space: normal; overflow-wrap: anywhere; cursor: pointer; }
.split-segmented label.selected { background: white; color: var(--color-primary); box-shadow: 0 1px 4px rgb(15 23 42 / 8%); }
.split-segmented label:has(input:focus-visible) { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.split-range { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.split-range label { color: var(--color-on-surface); font-size: 13px; font-weight: 550; line-height: 20px; }
.split-range input { width: 100%; min-width: 0; min-height: 42px; padding: 8px 12px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 70%, transparent); border-radius: 10px; background: white; color: var(--color-on-surface); font: inherit; font-size: 16px; line-height: 24px; }
.split-range input:focus { border-color: var(--color-primary-container); outline: 2px solid color-mix(in srgb, var(--color-primary-container) 25%, transparent); outline-offset: 1px; }
.split-range input[aria-invalid='true'] { border-color: color-mix(in srgb, var(--color-error) 55%, white); }
.split-help { font-size: 12px; line-height: 18px; }
.split-actions { display: flex; align-items: center; gap: 8px; }
.split-primary { min-height: 40px; padding: 8px 16px; background: var(--color-primary-container); color: white; }
.split-primary:hover:not(:disabled) { background: var(--color-primary); }
.split-primary:disabled { color: color-mix(in srgb, var(--color-primary-container) 55%, white); background: color-mix(in srgb, var(--color-primary-container) 28%, white); cursor: not-allowed; }
.split-quiet { min-height: 40px; padding: 8px 12px; color: var(--color-secondary); }
.split-quiet:hover { background: var(--color-surface-container-low); color: var(--color-on-surface); }
.split-progress { height: 2px; overflow: hidden; border-radius: 999px; background: color-mix(in srgb, var(--color-primary-container) 12%, white); }
.split-progress span { display: block; width: 100%; height: 100%; transform-origin: left center; background: var(--color-primary-container); }
.split-error { display: flex; align-items: flex-start; gap: 7px; margin: 0; color: var(--color-error); font-size: 13px; line-height: 20px; }
.split-source .split-error { margin-top: 6px; }
.split-error :deep(svg), .split-error .iconify { flex: 0 0 auto; width: 16px; height: 16px; margin-top: 2px; }
.split-results { margin-top: 16px; }
.split-results-header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 16px 16px 0; }
.split-results-header p { color: var(--color-secondary); font-size: 13px; line-height: 20px; }
.split-results ul { margin: 0; padding: 0; list-style: none; }
.split-results li { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 62px; padding: 10px 12px 10px 16px; }
.split-results li + li { border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); }
.split-result-copy { min-width: 0; }
.split-result-name { min-width: 0; overflow: hidden; color: var(--color-on-surface); font-size: 14px; font-weight: 550; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.split-result-meta { margin-top: 2px; color: var(--color-secondary); font-size: 12px; font-variant-numeric: tabular-nums; line-height: 18px; }
.split-download { flex: 0 0 auto; min-height: 36px; padding: 6px 10px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 70%, transparent); background: white; color: var(--color-on-surface); }
.split-download:hover { background: var(--color-surface-container-low); }
@media (max-width: 719px) {
  .split-actions, .split-results li { flex-direction: column; align-items: stretch; }
  .split-primary, .split-quiet, .split-download { width: 100%; min-height: 44px; }
  .split-replace { min-height: 44px; }
  .split-segmented label { min-height: 44px; }
  .split-results-header { align-items: flex-start; flex-direction: column; gap: 2px; }
}
@media (max-width: 639px) {
  .split-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .split-tool .split-heading h1 { font-size: 34px; line-height: 1.15; }
  .split-tool .split-heading p { font-size: 14px; }
  .split-source, .split-options, .split-results { border-radius: 14px; }
  .split-options { padding: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .split-breadcrumb a, .split-replace, .split-primary, .split-quiet, .split-download, .split-segmented label { transition: none; }
}
</style>
