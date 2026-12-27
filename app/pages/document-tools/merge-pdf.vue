<script setup lang="ts">
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import { formatImageBytes } from '~/processing/image-compression/image'
import { ProcessingError } from '~/processing/errors'
import { minimumMergeFiles } from '~/processing/merge-pdf/constraints'
import { MergePdfProcessor } from '~/processing/merge-pdf/processor'
import { PDF_UNREADABLE_MESSAGE, readPdfInfo } from '~/processing/pdf/info'
import type { ProcessingProgress } from '~/processing/types'

definePageMeta({ layout: 'default' })
const { t, tp, localePath } = useI18n()
const { mode, isAgentMode } = useAgentMode()
const tool = useLocalizedTool('merge-pdf')
const category = useCategoryCopy('document-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
if (!isAgentMode.value) {
  useBreadcrumbStructuredData(() => [
    { name: t('common.home'), path: localePath('/') },
    { name: category.value.name, path: localePath('/document-tools') },
    { name: tool.value.name, path: localePath('/document-tools/merge-pdf') },
  ])
}
const userMessage = useUserMessage()

interface MergeItem {
  id: number
  file: File
  pageCount: number | null
  error: string
  errorCode?: AgentErrorCode
  reading: boolean
}

interface MergeExecution {
  id: number
  inputRevision: number
  order: string
}

interface MergeReady {
  task: MergeExecution
  url: string
  pageCount: number
  size: number
}

const items = shallowRef<MergeItem[]>([])
const mounted = ref(false)
const inputRevision = ref(0)
const execution = shallowRef<MergeExecution>()
const cancelled = ref(false)
const invalidSelection = ref(false)
const result = shallowRef<MergeReady | null>(null)
const processing = ref(false)
const progress = ref<ProcessingProgress>({ value: 0 })
const actionError = ref('')
const canDrag = ref(false)
const dragFrom = ref(-1)
const dragOver = ref(-1)
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const list = useTemplateRef<HTMLElement>('list')
const addInput = useTemplateRef<HTMLInputElement>('addInput')
const merger = new MergePdfProcessor()
const reads = new Map<number, AbortController>()
let controller: AbortController | undefined
let generation = 0
let localId = 0
let removeDragMedia: (() => void) | undefined

const pageTotal = computed(() => items.value.some(item => item.pageCount == null)
  ? null
  : items.value.reduce((sum, item) => sum + (item.pageCount ?? 0), 0))
const totalSize = computed(() => items.value.reduce((sum, item) => sum + item.file.size, 0))
const summary = computed(() => {
  const files = tp('common.pdfFileCount', items.value.length)
  const size = formatImageBytes(totalSize.value)
  if (pageTotal.value == null) return t('pages.merge.summaryShort', { files, size })
  return t('pages.merge.summary', { files, pages: tp('common.pageCount', pageTotal.value), size })
})
const needsAnother = computed(() => {
  const only = items.value.length === 1 ? items.value[0] : undefined
  return !!only && !processing.value && !only.reading && !only.error && only.pageCount != null
})
const canMerge = computed(() => !processing.value && items.value.length >= minimumMergeFiles && items.value.every(item => item.pageCount != null && !item.error && !item.reading))
const resultMeta = computed(() => result.value ? `${tp('common.pageCount', result.value.pageCount)} · ${formatImageBytes(result.value.size)}` : '')
const showProgress = computed(() => processing.value && progress.value.stage === 'combining' && progress.value.value > 0 && progress.value.value < 1)

const order = computed(() => items.value.map(item => item.id).join(','))
const isResultValid = computed(() => !!result.value && result.value.task === execution.value
  && result.value.task.inputRevision === inputRevision.value && result.value.task.order === order.value
  && result.value.pageCount === pageTotal.value && canMerge.value)
const agentError = computed<AgentErrorCode | undefined>(() => {
  if (invalidSelection.value) return 'unsupported_format'
  if (actionError.value) return 'processing_failed'
  if (needsAnother.value) return 'invalid_input'
  return items.value.find(item => item.errorCode)?.errorCode
})
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (agentError.value) return 'error'
  if (items.value.some(item => item.reading)) return 'reading'
  if (processing.value) return 'processing'
  if (cancelled.value) return 'cancelled'
  if (isResultValid.value) return 'completed'
  return canMerge.value ? 'ready' : 'idle'
})
const resultBinding = computed(() => {
  const output = result.value
  if (!output || !isResultValid.value) return {}
  return {
    'data-agent-input-revision': output.task.inputRevision,
    'data-agent-execution-id': output.task.id,
    'data-agent-applied-order': output.task.order,
    'data-agent-page-count': output.pageCount,
    'data-agent-outcome': 'merged',
  }
})

function guardDownload(event: MouseEvent) {
  const link = event.currentTarget
  if (!isResultValid.value || !(link instanceof HTMLAnchorElement) || link.href !== result.value?.url) event.preventDefault()
}

function messageFor(cause: unknown, fallback: string) {
  if (cause instanceof ProcessingError && cause.code !== 'cancelled' && cause.message && cause.message !== cause.code) return cause.message
  return fallback
}

function pagesLabel(item: MergeItem) {
  if (item.pageCount == null) return t('common.readingPdf')
  return tp('common.pageCount', item.pageCount)
}

function clearResult() {
  if (result.value) URL.revokeObjectURL(result.value.url)
  result.value = null
}

function cancelMerge() {
  if (!processing.value && !controller) return
  cancelled.value = true
  generation += 1
  controller?.abort()
  controller = undefined
  processing.value = false
  progress.value = { value: 0 }
}

function onListEdited() {
  inputRevision.value++
  clearResult()
  actionError.value = ''
  cancelMerge()
  cancelled.value = false
  invalidSelection.value = false
}

function rejectSelection() {
  onListEdited()
  invalidSelection.value = true
}

function stopRead(id: number) {
  reads.get(id)?.abort()
  reads.delete(id)
}

function patch(id: number, partial: Partial<MergeItem>) {
  if (!items.value.some(item => item.id === id)) return
  items.value = items.value.map(item => item.id === id ? { ...item, ...partial } : item)
}

async function readItem(id: number, file: File) {
  stopRead(id)
  const current = new AbortController()
  reads.set(id, current)
  try {
    const info = await readPdfInfo(file, current.signal)
    if (reads.get(id) !== current || current.signal.aborted) return
    patch(id, { reading: false, pageCount: info.pageCount, error: '' })
  }
  catch (cause) {
    if (reads.get(id) !== current || current.signal.aborted) return
    const code = cause instanceof ProcessingError ? cause.code : undefined
    const errorCode = code === 'unsupported-format' ? 'unsupported_format' : code === 'invalid-input' ? 'invalid_input' : 'input_read_failed'
    patch(id, { reading: false, pageCount: null, error: messageFor(cause, PDF_UNREADABLE_MESSAGE), errorCode })
  }
  finally {
    if (reads.get(id) === current) reads.delete(id)
  }
}

function addFiles(files: File[]) {
  if (!files.length) return
  onListEdited()
  const added = files.map(file => ({ id: ++localId, file, pageCount: null, error: '', reading: true }))
  items.value = [...items.value, ...added]
  for (const item of added) void readItem(item.id, item.file)
}

function onAddFiles(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const files = Array.from(input.files ?? [])
  input.value = ''
  addFiles(files)
}

function reorder(from: number, to: number) {
  if (from === to || from < 0 || to < 0 || from >= items.value.length || to >= items.value.length) return
  const next = items.value.slice()
  const [item] = next.splice(from, 1)
  if (!item) return
  next.splice(to, 0, item)
  items.value = next
  onListEdited()
}

async function move(index: number, direction: -1 | 1) {
  const target = index + direction
  reorder(index, target)
  await nextTick()
  const row = list.value?.querySelector<HTMLElement>(`[data-row="${target}"]`)
  const preferred = row?.querySelector<HTMLButtonElement>(`[data-move="${direction < 0 ? 'up' : 'down'}"]:not(:disabled)`)
  const fallback = row?.querySelector<HTMLButtonElement>('[data-move="remove"]')
  ;(preferred ?? fallback)?.focus()
}

async function removeItem(id: number) {
  stopRead(id)
  onListEdited()
  items.value = items.value.filter(item => item.id !== id)
  if (items.value.length) return
  await nextTick()
  pickerArea.value?.querySelector('button')?.focus()
}

function onDragStart(index: number, event: DragEvent) {
  if (!canDrag.value || (event.target instanceof Element && event.target.closest('button, a, input'))) {
    event.preventDefault()
    return
  }
  dragFrom.value = index
  event.dataTransfer?.setData('text/plain', String(index))
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

function onDragOver(index: number, event: DragEvent) {
  if (dragFrom.value < 0) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  dragOver.value = index
}

function onDrop(index: number) {
  const from = dragFrom.value
  dragFrom.value = -1
  dragOver.value = -1
  if (from >= 0) reorder(from, index)
}

function onDragEnd() {
  dragFrom.value = -1
  dragOver.value = -1
}

async function merge() {
  if (!canMerge.value) return
  const task = { id: (execution.value?.id ?? 0) + 1, inputRevision: inputRevision.value, order: order.value }
  execution.value = task
  cancelled.value = false
  const token = ++generation
  controller?.abort()
  const current = new AbortController()
  controller = current
  clearResult()
  actionError.value = ''
  progress.value = { value: 0, stage: 'reading', message: 'Reading PDFs…' }
  processing.value = true
  const files = items.value.map(item => item.file)
  try {
    const output = await merger.process({ files }, {
      signal: current.signal,
      onProgress: (value) => { if (token === generation && !current.signal.aborted) progress.value = value },
    })
    if (token !== generation || current.signal.aborted) return
    if (task.inputRevision !== inputRevision.value || task.order !== order.value || output.pageCount !== pageTotal.value) {
      throw new ProcessingError('processing-failed')
    }
    const blob = new Blob([new Uint8Array(output.bytes)], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    if (token !== generation || current.signal.aborted) {
      URL.revokeObjectURL(url)
      return
    }
    result.value = { task, url, pageCount: output.pageCount, size: blob.size }
  }
  catch (cause) {
    if (token !== generation) return
    if (cause instanceof ProcessingError && cause.code === 'cancelled') {
      cancelled.value = true
      return
    }
    actionError.value = messageFor(cause, 'Unable to merge these PDFs.')
  }
  finally {
    if (token === generation) {
      processing.value = false
      if (controller === current) controller = undefined
    }
  }
}

function releasePage() {
  mounted.value = false
  generation += 1
  controller?.abort()
  controller = undefined
  for (const id of [...reads.keys()]) stopRead(id)
  merger.dispose()
  clearResult()
  items.value = []
  execution.value = undefined
}

useAgentDocument(releasePage)
onMounted(() => {
  const media = window.matchMedia('(hover: hover) and (pointer: fine)')
  const update = () => { canDrag.value = media.matches }
  update()
  media.addEventListener('change', update)
  removeDragMedia = () => media.removeEventListener('change', update)
  mounted.value = true
})
onBeforeUnmount(() => {
  removeDragMedia?.()
  releasePage()
})
</script>

<template>
  <div class="merge-tool">
    <nav v-if="!isAgentMode" :aria-label="t('common.breadcrumb')" class="merge-breadcrumb">
      <NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <NuxtLink :to="localePath('/document-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>
    <header class="merge-heading">
      <ToolsPageTitle><h1>{{ tool.name }}</h1></ToolsPageTitle>
      <AgentModeBar v-if="isAgentMode" />
      <p v-else>{{ tool.description }}</p>
    </header>

    <div
      data-agent-tool="merge-pdf"
      :data-agent-version="agentContractVersion"
      :data-agent-mode="mode"
      :data-agent-state="agentState"
      :data-agent-error="agentError"
      :data-agent-input-revision="inputRevision"
      :data-agent-input-type="pageTotal ? 'application/pdf' : undefined"
      :data-agent-execution-id="execution?.id ?? 0"
      :data-agent-execution-revision="execution?.inputRevision"
      :data-agent-file-count="items.length"
      :data-agent-page-count="pageTotal"
      :data-agent-order="order || undefined"
      :data-agent-applied-order="execution?.inputRevision === inputRevision ? execution.order : undefined"
      :data-agent-outcome="isResultValid ? 'merged' : undefined"
    >
      <div v-if="!items.length" ref="pickerArea" class="merge-entry">
        <FilePicker
          :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
          accept="application/pdf,.pdf"
          :primary-text="t('pages.merge.drop')"
          multiple
          local-only
          @select="addFiles"
          @invalid="rejectSelection"
        />
      </div>

      <section v-else class="merge-workspace" :aria-busy="processing" :aria-label="t('pages.merge.workspace')">
        <div class="merge-surface">
          <ul ref="list" class="merge-list" data-agent-id="file-list">
            <li
              v-for="(item, index) in items"
              :key="item.id"
              :data-agent-id="`file-${item.id}`"
              :data-agent-position="index + 1"
              :data-agent-page-count="item.pageCount"
              :data-agent-error="item.errorCode"
              class="merge-row"
              :class="{ 'is-dragging': dragFrom === index, 'is-drop': dragOver === index && dragFrom !== index, 'is-error': !!item.error }"
              :data-row="index"
              :draggable="canDrag"
              @dragstart="onDragStart(index, $event)"
              @dragover="onDragOver(index, $event)"
              @drop="onDrop(index)"
              @dragend="onDragEnd"
            >
              <span class="merge-grip" :class="{ 'is-active': canDrag }" :title="t('pages.merge.reorder')" aria-hidden="true">
                <UIcon name="i-lucide-grip-vertical" />
              </span>
              <span class="merge-index">{{ index + 1 }}</span>
              <div class="merge-main">
                <div class="merge-name-wrap">
                  <UIcon name="i-lucide-file-text" class="merge-doc" aria-hidden="true" />
                  <p class="merge-name" :data-agent-id="`name-${item.id}`" :title="item.file.name">{{ item.file.name }}</p>
                </div>
                <p v-if="item.error" class="merge-meta is-error" role="alert">{{ userMessage(item.error) }}</p>
                <p v-else class="merge-meta">{{ pagesLabel(item) }} <span aria-hidden="true">·</span> {{ formatImageBytes(item.file.size) }}</p>
              </div>
              <div class="merge-row-actions">
                <button type="button" :data-agent-id="`move-up-${item.id}`" class="merge-icon-button" data-move="up" :disabled="index === 0" :aria-label="t('pages.merge.moveUp', { name: item.file.name })" @click="move(index, -1)">
                  <UIcon name="i-lucide-chevron-up" aria-hidden="true" />
                </button>
                <button type="button" :data-agent-id="`move-down-${item.id}`" class="merge-icon-button" data-move="down" :disabled="index === items.length - 1" :aria-label="t('pages.merge.moveDown', { name: item.file.name })" @click="move(index, 1)">
                  <UIcon name="i-lucide-chevron-down" aria-hidden="true" />
                </button>
                <button type="button" :data-agent-id="`remove-${item.id}`" class="merge-icon-button merge-remove" data-move="remove" :aria-label="t('pages.merge.remove', { name: item.file.name })" @click="removeItem(item.id)">
                  <UIcon name="i-lucide-x" aria-hidden="true" />
                </button>
              </div>
            </li>
          </ul>
          <input ref="addInput" data-agent-id="add-file" class="merge-file-input" type="file" accept="application/pdf,.pdf" multiple tabindex="-1" aria-hidden="true" @change="onAddFiles">
          <button type="button" data-agent-id="choose-add" class="merge-add" @click="addInput?.click()">
            <UIcon name="i-lucide-plus" aria-hidden="true" />{{ t('pages.merge.add') }}
          </button>
        </div>

        <div class="merge-bar">
          <p class="merge-summary">{{ summary }}</p>
          <div class="merge-bar-actions">
            <button type="button" data-agent-id="submit" class="merge-primary" :disabled="!canMerge" :aria-busy="processing" :aria-describedby="needsAnother ? 'merge-hint' : undefined" @click="merge">
              {{ processing ? t('pages.merge.merging') : t('pages.merge.merge') }}
            </button>
            <button v-if="processing" type="button" data-agent-id="cancel" class="merge-quiet" @click="cancelMerge">{{ t('common.cancel') }}</button>
          </div>
        </div>
        <p v-if="needsAnother" id="merge-hint" class="merge-hint">{{ t('pages.merge.needAnother') }}</p>
        <p v-if="processing" class="merge-status" role="status">{{ progress.message ? userMessage(progress.message) : t('pages.merge.merging') }}</p>
        <div v-if="showProgress" class="merge-progress" aria-hidden="true"><span :style="{ transform: `scaleX(${progress.value})` }" /></div>
        <p v-if="actionError" class="merge-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(actionError) }}</p>

        <div v-if="result && isResultValid" data-agent-id="result" v-bind="resultBinding" class="merge-result" role="status">
          <div class="merge-result-copy">
            <p class="merge-result-title">{{ t('pages.merge.ready') }}</p>
            <p class="merge-result-meta">{{ resultMeta }}</p>
          </div>
          <a class="merge-download" data-agent-id="download" v-bind="resultBinding" :href="result.url" download="merged.pdf" @click="guardDownload">
            <UIcon name="i-lucide-download" aria-hidden="true" />{{ t('pages.merge.download') }}
          </a>
        </div>
      </section>
    </div>
    <ToolsFacts v-if="!isAgentMode" id="merge-pdf" />
    <ToolsGuide v-if="!isAgentMode" id="merge-pdf" />
  </div>
</template>

<style scoped>
.merge-tool { width: 100%; }
.merge-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.merge-breadcrumb a { color: inherit; text-decoration: none; transition: color 180ms ease; }
.merge-breadcrumb a:hover { color: var(--color-primary); }
.merge-breadcrumb :deep(svg), .merge-breadcrumb .iconify { width: 13px; height: 13px; }
.merge-heading { margin-bottom: 28px; }
.merge-tool .merge-heading h1 { margin: 0 0 12px; color: var(--color-on-surface); font-size: 42px; line-height: 1.12; font-weight: 700; letter-spacing: -.035em; }
.merge-tool .merge-heading p { margin: 0; color: var(--color-secondary); font-size: 15px; line-height: 1.6; }
.merge-entry, .merge-workspace { width: 100%; max-width: 960px; margin-inline: auto; }
.merge-surface { border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 16px; background: white; box-shadow: 0 1px 2px rgb(11 28 48 / 5%); }
.merge-list { margin: 0; padding: 0; list-style: none; }
.merge-row { display: flex; align-items: center; gap: 10px; min-height: 62px; padding: 8px 10px 8px 12px; }
.merge-row + .merge-row { border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); }
.merge-row.is-dragging { opacity: .55; }
.merge-row.is-drop { background: color-mix(in srgb, var(--color-primary-container) 6%, white); }
.merge-grip { display: grid; place-items: center; flex: 0 0 auto; width: 20px; color: var(--color-outline); }
.merge-grip.is-active { cursor: grab; }
.merge-grip :deep(svg), .merge-grip .iconify { width: 16px; height: 16px; }
.merge-index { flex: 0 0 auto; width: 1.5rem; color: var(--color-secondary); font-size: 13px; font-variant-numeric: tabular-nums; line-height: 20px; text-align: right; }
.merge-main { display: flex; align-items: center; gap: 16px; flex: 1 1 auto; min-width: 0; }
.merge-name-wrap { display: flex; align-items: center; gap: 8px; flex: 1 1 auto; min-width: 0; }
.merge-doc { flex: 0 0 auto; width: 18px; height: 18px; color: var(--color-primary-container); }
.merge-tool .merge-name, .merge-tool .merge-meta, .merge-tool .merge-summary, .merge-tool .merge-hint, .merge-tool .merge-status, .merge-tool .merge-result-title, .merge-tool .merge-result-meta { margin: 0; }
.merge-name { min-width: 0; overflow: hidden; color: var(--color-on-surface); font-size: 14px; font-weight: 550; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.merge-meta { flex: 0 1 auto; max-width: 46%; color: var(--color-secondary); font-size: 12px; font-variant-numeric: tabular-nums; line-height: 18px; text-align: right; white-space: nowrap; }
.merge-meta > span { margin-inline: 4px; }
.merge-meta.is-error { color: var(--color-error); white-space: normal; text-align: left; }
.merge-row.is-error .merge-main { flex-direction: column; align-items: stretch; gap: 2px; }
.merge-row.is-error .merge-name-wrap { padding-top: 1px; }
.merge-row.is-error .merge-meta { max-width: none; }
.merge-row-actions { display: flex; flex: 0 0 auto; align-items: center; gap: 2px; }
.merge-icon-button, .merge-add, .merge-primary, .merge-quiet, .merge-download { display: inline-flex; align-items: center; justify-content: center; gap: 7px; border: 0; border-radius: 10px; font: inherit; font-size: 13px; font-weight: 550; line-height: 20px; text-decoration: none; }
.merge-icon-button { width: 32px; height: 32px; padding: 0; background: transparent; color: var(--color-secondary); }
.merge-icon-button :deep(svg), .merge-icon-button .iconify { width: 16px; height: 16px; }
.merge-icon-button:hover:not(:disabled) { background: var(--color-surface-container-low); color: var(--color-on-surface); }
.merge-remove:hover:not(:disabled) { color: var(--color-error); }
.merge-icon-button:disabled { color: var(--color-outline); cursor: not-allowed; }
.merge-file-input { display: none; }
.merge-add { width: 100%; min-height: 48px; border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); border-radius: 0 0 16px 16px; background: transparent; color: var(--color-primary); }
.merge-add:hover { background: color-mix(in srgb, var(--color-primary-container) 4%, white); }
.merge-add :deep(svg), .merge-add .iconify { width: 16px; height: 16px; }
.merge-bar { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-top: 16px; }
.merge-summary { color: var(--color-secondary); font-size: 13px; font-variant-numeric: tabular-nums; line-height: 20px; }
.merge-bar-actions { display: flex; flex: 0 0 auto; align-items: center; gap: 8px; }
.merge-primary { min-height: 40px; padding: 8px 16px; background: var(--color-primary-container); color: white; }
.merge-primary:hover:not(:disabled) { background: var(--color-primary); }
.merge-primary:disabled { color: color-mix(in srgb, var(--color-primary-container) 55%, white); background: color-mix(in srgb, var(--color-primary-container) 28%, white); cursor: not-allowed; }
.merge-quiet { min-height: 40px; padding: 8px 12px; background: transparent; color: var(--color-secondary); }
.merge-quiet:hover { background: var(--color-surface-container-low); color: var(--color-on-surface); }
.merge-hint, .merge-status { margin-top: 8px; color: var(--color-secondary); font-size: 13px; line-height: 20px; }
.merge-progress { height: 2px; margin-top: 8px; overflow: hidden; border-radius: 999px; background: color-mix(in srgb, var(--color-primary-container) 12%, white); }
.merge-progress span { display: block; width: 100%; height: 100%; transform-origin: left center; background: var(--color-primary-container); }
.merge-error { display: flex; align-items: flex-start; gap: 7px; margin: 10px 0 0; color: var(--color-error); font-size: 13px; line-height: 20px; }
.merge-error :deep(svg), .merge-error .iconify { flex: 0 0 auto; width: 16px; height: 16px; margin-top: 2px; }
.merge-result { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-top: 16px; padding: 14px 14px 14px 16px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 16px; background: white; box-shadow: 0 1px 2px rgb(11 28 48 / 5%); }
.merge-result-title { color: var(--color-on-surface); font-size: 14px; font-weight: 600; line-height: 20px; }
.merge-result-meta { margin-top: 2px; color: var(--color-secondary); font-size: 12px; font-variant-numeric: tabular-nums; line-height: 18px; }
.merge-download { flex: 0 0 auto; min-height: 40px; padding: 8px 14px; background: var(--color-primary-container); color: white; }
.merge-download:hover { background: var(--color-primary); }
.merge-download :deep(svg), .merge-download .iconify { width: 16px; height: 16px; }
@media (max-width: 719px) {
  .merge-grip { display: none; }
  .merge-main { flex-direction: column; align-items: flex-start; gap: 2px; }
  .merge-meta, .merge-row.is-error .merge-meta { max-width: none; text-align: left; white-space: normal; }
  .merge-icon-button { width: 44px; height: 44px; }
  .merge-bar, .merge-result { flex-direction: column; align-items: stretch; }
  .merge-primary, .merge-download, .merge-quiet { width: 100%; }
}
@media (max-width: 639px) {
  .merge-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .merge-tool .merge-heading h1 { font-size: 34px; line-height: 1.15; }
  .merge-tool .merge-heading p { font-size: 14px; }
  .merge-row { padding-inline: 8px; }
  .merge-surface, .merge-result { border-radius: 14px; }
}
@media (prefers-reduced-motion: reduce) {
  .merge-breadcrumb a, .merge-icon-button, .merge-add, .merge-primary, .merge-quiet, .merge-download { transition: none; }
}
</style>
