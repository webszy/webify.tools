<script setup lang="ts">
import { agentContractVersion, type AgentToolState } from '~/agent/contract'
import PdfImageToolPage from '~/components/tools/PdfImageToolPage.vue'
import { formatImageBytes } from '~/processing/image-compression/image'
import type { PageMargin, PaperSize } from '~/processing/pdf-image/geometry'
import { convertImages, IMAGE_ACCEPT, IMAGE_BYTES, prepareImage, type ImageSource } from '~/processing/pdf-image/image-to-pdf'
import { conversionError, IMAGE_BATCH_BYTES, IMAGE_BATCH_PIXELS, IMAGE_COUNT } from '~/processing/pdf-image/shared'

interface ImageRow extends ImageSource { mimeType: string, id: number, url: string }
const { messages, t } = useI18n()
const copy = computed(() => messages.value.pages.pdfImage)
const imageCopy = computed(() => copy.value.image)
const images = shallowRef<ImageRow[]>([])
const paper = ref<PaperSize>('a4')
const margin = ref<PageMargin>(0)
const reading = ref(false)
const readProgress = ref({ done: 0, total: 0 })
const issues = ref<{ name: string, error: ReturnType<typeof conversionError> }[]>([])
let reader: AbortController | undefined
let nextId = 0
const dragId = ref<number>()
const dragTarget = ref<number>()
const dragType = 'application/x-webify-image-to-pdf'
const {
  result, progress, busy, cancelled, exportError, clearOutput, runOutput, cancelOutput,
  inputRevision, executionId, executionRevision, inputChanged, guardDownload,
} = usePdfImageOutput()
const locked = computed(() => reading.value || busy.value)

const { mode, isAgentMode } = useAgentMode()
const mounted = ref(false)
const rejected = ref(false)
const issueCount = computed(() => issues.value.length + Number(rejected.value))
const order = computed(() => images.value.map(row => row.id).join(','))
const applied = shallowRef<{ order: string, paper: PaperSize, margin: PageMargin }>()
const agentError = computed(() => issueCount.value ? 'invalid_input' : exportError.value ? 'processing_failed' : undefined)
const state = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (reading.value) return 'reading'
  if (agentError.value) return 'error'
  if (cancelled.value) return 'cancelled'
  if (busy.value) return 'processing'
  if (!images.value.length) return 'idle'
  if (!result.value) return 'ready'
  return executionRevision.value === inputRevision.value && applied.value?.order === order.value
    && applied.value.paper === paper.value && applied.value.margin === margin.value ? 'completed' : 'stale'
})
const resultBinding = computed(() => state.value === 'completed' && result.value && applied.value ? {
  'data-agent-input-revision': executionRevision.value,
  'data-agent-execution-id': executionId.value,
  'data-agent-applied-order': applied.value.order,
  'data-agent-applied-paper': applied.value.paper,
  'data-agent-applied-margin': applied.value.margin,
  'data-agent-page-count': images.value.length,
  'data-agent-output-bytes': result.value.bytes,
  'data-agent-outcome': 'pdf',
} : {})

function invalidSelection() {
  issues.value = []
  if (isAgentMode.value) {
    inputChanged()
    rejected.value = true
  }
}

async function addImages(files: File[]) {
  if (locked.value || !files.length) return
  inputChanged()
  rejected.value = false
  issues.value = []
  if (images.value.length + files.length > IMAGE_COUNT
    || [...images.value.map(image => image.file), ...files].reduce((sum, file) => sum + file.size, 0) > IMAGE_BATCH_BYTES) {
    issues.value = [{ name: '', error: 'batchLimit' }]
    return
  }
  const current = new AbortController()
  reader = current
  reading.value = true
  readProgress.value = { done: 0, total: files.length }
  let pixels = images.value.reduce((sum, image) => sum + image.width * image.height, 0)
  try {
    for (const file of files) {
      try {
        const { thumbnail, ...image } = await prepareImage(file, IMAGE_BATCH_PIXELS - pixels, current.signal)
        if (current.signal.aborted) break
        images.value = [...images.value, { ...image, id: ++nextId, url: URL.createObjectURL(thumbnail) }]
        pixels += image.width * image.height
      }
      catch (cause) {
        if (current.signal.aborted) break
        issues.value.push({ name: file.name, error: conversionError(cause, 'invalidImage') })
      }
      readProgress.value.done++
    }
  }
  finally {
    reading.value = false
    reader = undefined
  }
}

function remove(id: number) {
  if (locked.value) return
  const item = images.value.find(image => image.id === id)
  if (!item) return
  URL.revokeObjectURL(item.url)
  images.value = images.value.filter(image => image.id !== id)
  inputChanged()
}

function clear() {
  rejected.value = false
  reader?.abort()
  for (const image of images.value) URL.revokeObjectURL(image.url)
  images.value = []
  issues.value = []
  inputChanged()
}

function move(from: number, to: number) {
  if (locked.value || from === to || !images.value[from] || !images.value[to]) return
  const order = [...images.value]
  const [item] = order.splice(from, 1)
  order.splice(to, 0, item!)
  images.value = order
  inputChanged()
}

function dragStart(event: DragEvent, id: number) {
  if (!event.dataTransfer || locked.value) { event.preventDefault(); return }
  dragId.value = id
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData(dragType, String(id))
}

function ownDrag(event: DragEvent) {
  return dragId.value !== undefined && !locked.value && event.dataTransfer?.types.includes(dragType)
}

function dragOver(event: DragEvent, id: number) {
  if (!ownDrag(event)) return
  event.preventDefault()
  dragTarget.value = id
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
}

function dragEnd() {
  dragId.value = undefined
  dragTarget.value = undefined
}

function drop(event: DragEvent, to: number) {
  if (!ownDrag(event)) return
  event.preventDefault()
  if (event.dataTransfer?.getData(dragType) === String(dragId.value)) move(images.value.findIndex(row => row.id === dragId.value), to)
  dragEnd()
}

function run() {
  if (locked.value || !images.value.length || (isAgentMode.value && issueCount.value)) return
  const snapshot = [...images.value]
  const size = paper.value
  const inset = margin.value
  applied.value = { order: order.value, paper: size, margin: inset }
  return runOutput((signal, report) => convertImages(snapshot, size, inset, signal, report))
}

watch([paper, margin], clearOutput, { flush: 'sync' })
onMounted(() => { mounted.value = true })
useAgentDocument(clear)
onBeforeUnmount(clear)
</script>

<template>
  <PdfImageToolPage
    id="image-to-pdf"
    data-agent-tool="image-to-pdf"
    :data-agent-version="agentContractVersion"
    :data-agent-mode="mode"
    :data-agent-state="state"
    :data-agent-error="agentError"
    :data-agent-input-revision="inputRevision"
    :data-agent-execution-id="executionId"
    :data-agent-execution-revision="executionRevision"
    :data-agent-file-count="images.length"
    :data-agent-order="order"
    :data-agent-issue-count="issueCount"
    :data-agent-effective-paper="paper"
    :data-agent-effective-margin="margin"
    v-bind="resultBinding"
  >
    <FilePicker
      :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
      :accept="IMAGE_ACCEPT" multiple :max-file-size="IMAGE_BYTES" :max-files="IMAGE_COUNT"
      :disabled="locked" :primary-text="images.length ? imageCopy.add : imageCopy.drop" :detail-text="imageCopy.inputLimit"
      @select="addImages" @invalid="invalidSelection"
    />
    <ul v-if="issues.length" class="converter-alert mt-3 text-sm" role="alert">
      <li v-for="(issue, index) in issues" :key="index">{{ issue.name ? issue.name + ' · ' : '' }}{{ copy.errors[issue.error] }}</li>
    </ul>
    <div v-if="reading || images.length" class="converter-panel">
      <div class="converter-actions justify-between">
        <h2 class="converter-heading">{{ imageCopy.order }}</h2>
        <button v-if="!busy" type="button" class="tool-page-button tool-page-button-quiet" data-agent-id="clear" @click="clear">{{ imageCopy.clear }}</button>
      </div>
      <div v-if="reading" class="converter-progress" role="status">
        <span>{{ t('pages.pdfImage.image.preparing', readProgress) }}</span>
        <progress :value="readProgress.done" :max="readProgress.total" :aria-label="imageCopy.order" />
      </div>
      <p v-if="images.length > 1">{{ imageCopy.sortHint }}</p>
      <ol data-agent-id="file-list" class="image-list">
        <li
          v-for="(image, index) in images" :key="image.id" :class="{ 'drop-target': dragTarget === image.id && dragId !== image.id }"
          :data-agent-id="`file-${image.id}`" :data-agent-position="index + 1"
          :data-agent-input-type="image.mimeType" :data-agent-input-width="image.width" :data-agent-input-height="image.height"
          @dragover="dragOver($event, image.id)" @drop="drop($event, index)"
        >
          <button
            type="button" class="image-action image-grip" :disabled="locked || images.length < 2" :draggable="!locked && images.length > 1"
            :aria-label="t('pages.smartPrint.dragImage', { name: image.file.name })"
            @dragstart.stop="dragStart($event, image.id)" @dragend="dragEnd"
          ><UIcon name="i-lucide-grip-vertical" aria-hidden="true" /></button>
          <div class="image-thumb" @dragstart.prevent><ImageLoader :src="image.url" alt="" fit="contain" loading="lazy" /></div>
          <div class="image-filename">
            <strong>{{ index + 1 }}. <span :data-agent-id="`name-${image.id}`">{{ image.file.name }}</span></strong>
            <p>{{ image.width }} × {{ image.height }} px</p>
          </div>
          <div class="image-actions">
            <button type="button" class="image-action" :disabled="locked || index === 0" :aria-label="t('pages.smartPrint.moveUp', { name: image.file.name })" :data-agent-id="`move-up-${image.id}`" @click="move(index, index - 1)"><UIcon name="i-lucide-arrow-up" aria-hidden="true" /></button>
            <button type="button" class="image-action" :disabled="locked || index === images.length - 1" :aria-label="t('pages.smartPrint.moveDown', { name: image.file.name })" :data-agent-id="`move-down-${image.id}`" @click="move(index, index + 1)"><UIcon name="i-lucide-arrow-down" aria-hidden="true" /></button>
            <button type="button" class="image-action" :disabled="locked" :aria-label="t('pages.smartPrint.remove', { name: image.file.name })" :data-agent-id="`remove-${image.id}`" @click="remove(image.id)"><UIcon name="i-lucide-x" aria-hidden="true" /></button>
          </div>
        </li>
      </ol>

      <template v-if="images.length">
        <div class="converter-controls">
          <label>{{ imageCopy.paper }}
            <select v-model="paper" data-agent-id="paper" :disabled="locked">
              <option value="a4">A4</option>
              <option value="letter">{{ imageCopy.letter }}</option>
              <option value="fit">{{ imageCopy.fit }}</option>
            </select>
          </label>
          <label>{{ imageCopy.margin }}
            <select v-model="margin" data-agent-id="margin" :disabled="locked">
              <option :value="0">{{ imageCopy.none }}</option>
              <option :value="10">10 mm</option>
            </select>
          </label>
        </div>
        <p>{{ imageCopy.orientation }}</p>
        <div class="converter-actions">
          <button type="button" class="tool-page-button tool-page-button-primary" :disabled="locked || (isAgentMode && issueCount > 0)" data-agent-id="submit" @click="run">{{ imageCopy.convert }}</button>
          <button v-if="busy" type="button" class="tool-page-button tool-page-button-quiet" :disabled="cancelled" data-agent-id="cancel" @click="cancelOutput">{{ t('common.cancel') }}</button>
        </div>

        <div v-if="busy && !cancelled" class="converter-progress" role="status">
          <span>{{ progress.done === images.length ? imageCopy.saving : t('pages.pdfImage.converting', { done: progress.done, total: images.length }) }}</span>
          <progress :value="progress.done === images.length ? undefined : progress.done" :max="images.length" :aria-label="imageCopy.convert" />
        </div>
        <p v-if="cancelled" role="status">{{ copy.cancelled }}</p>
        <p v-if="exportError" class="converter-alert" role="alert">{{ copy.errors[exportError] }}</p>
        <div v-if="result && (!isAgentMode || state === 'completed')" data-agent-id="result" v-bind="resultBinding" class="converter-output">
          <div><strong>{{ result.name }}</strong><p>{{ formatImageBytes(result.bytes) }}</p></div>
          <a class="tool-page-button tool-page-button-primary" :href="result.url" :download="result.name" data-agent-id="download" v-bind="resultBinding" @click="guardDownload">
            <UIcon name="i-lucide-download" aria-hidden="true" />{{ t('common.download') }}
          </a>
        </div>
      </template>
    </div>
  </PdfImageToolPage>
</template>

<style scoped>
.image-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.image-list li { display: grid; align-items: center; grid-template-columns: 40px 48px minmax(0, 1fr) auto; gap: 8px; min-width: 0; padding: 6px; border: 1px solid var(--color-outline-variant); border-radius: 10px; }
.image-list .drop-target { outline: 2px solid var(--color-primary-container); }
.image-thumb { width: 48px; height: 48px; border-radius: 6px; overflow: hidden; background: var(--color-surface-container-low); }
.image-thumb :deep(.image-loader) { height: 100%; }
.image-filename strong { display: block; font-size: 13px; overflow-wrap: anywhere; }
.image-actions { display: flex; gap: 2px; justify-content: flex-end; }
.image-action { display: grid; place-items: center; min-width: 44px; min-height: 44px; border-radius: 8px; color: var(--color-secondary); }
.image-action:hover:not(:disabled) { background: var(--color-surface-container-low); }
.image-action:disabled { opacity: .35; }
.image-grip:not(:disabled) { cursor: grab; }
@media (max-width: 540px) {
  .image-list li { grid-template-columns: 44px 48px minmax(0, 1fr); }
  .image-actions { grid-column: 1 / -1; }
}
</style>
