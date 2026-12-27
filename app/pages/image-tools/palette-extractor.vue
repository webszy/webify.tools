<script setup lang="ts">
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import { ProcessingError } from '~/processing/errors'
import { colorCounts, colorFormats, formatColor, inkColor, type ColorCount, type ColorFormat, type PaletteColor } from '~/processing/palette/colors'
import { paletteDefaults } from '~/processing/palette/constraints'
import { extractPalette, PALETTE_ACCEPT, PALETTE_MAX_BYTES, readPaletteImage } from '~/processing/palette/extract'
import { exportFormats, paletteBlob, paletteFilename, type ExportFormat } from '~/processing/palette/export'

const { messages, t, localePath } = useI18n()
const { mode, isAgentMode } = useAgentMode()
const tool = useLocalizedTool('palette-extractor')
const category = useCategoryCopy('image-tools')
const copy = computed(() => messages.value.pages.palette)
const guide = computed(() => messages.value.tools['palette-extractor'].content)
const { localizedTools } = useLocalizedTools()
const related = computed(() => localizedTools.value.filter(item => item.status === 'ready' && ['compress-image', 'convert-image', 'exif-viewer'].includes(item.id)))
const toast = useToast()
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })

type Source = Awaited<ReturnType<typeof readPaletteImage>> & { file: File, url: string }
type ErrorKey = keyof typeof copy.value.errors
const source = shallowRef<Source | null>(null)
const palette = shallowRef<PaletteColor[]>([])
const count = ref<ColorCount>(paletteDefaults.count)
const format = ref<ColorFormat>(paletteDefaults.format)
const ignoreWhite = ref<boolean>(paletteDefaults.ignoreWhite)
const reading = ref(false)
const extracting = ref(false)
const exporting = ref(false)
const error = ref<ErrorKey | ''>('')
const previewOpen = ref(false)
const replacement = useTemplateRef<HTMLInputElement>('replacement')
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const downloads = new Map<string, ReturnType<typeof setTimeout>>()
let reader: AbortController | undefined
const dominant = computed(() => palette.value[0])
// The extractor's ordered list owns the serials. Switching notation keeps them intact.
const members = computed(() => palette.value.map((color, index) => ({ id: index + 1, color })))
const mounted = ref(false)
const inputRevision = ref(0)
const execution = shallowRef<{ id: number, revision: number, count: ColorCount, ignoreWhite: boolean }>()
const exportFailed = ref(false)
const agentError = computed<AgentErrorCode | undefined>(() => {
  if (exportFailed.value) return 'download_start_failed'
  if (error.value === 'extractFailed') return 'processing_failed'
  if (error.value === 'unsupportedFormat' || error.value === 'animated') return 'unsupported_format'
  if (error.value === 'unsupportedBrowser') return 'input_read_failed'
  if (error.value) return 'invalid_input'
  return undefined
})
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (reading.value) return 'reading'
  if (agentError.value) return 'error'
  if (!source.value) return 'idle'
  if (extracting.value) return 'processing'
  const task = execution.value
  return task?.revision === inputRevision.value && task.count === count.value && task.ignoreWhite === ignoreWhite.value
    ? 'completed' : 'stale'
})
const resultBinding = computed(() => {
  const task = execution.value
  if (!task || agentState.value !== 'completed') return {}
  return {
    'data-agent-input-revision': task.revision,
    'data-agent-execution-id': task.id,
    'data-agent-applied-count': task.count,
    'data-agent-applied-ignore-white': task.ignoreWhite,
    'data-agent-applied-format': format.value,
    'data-agent-result-count': members.value.length,
    'data-agent-outcome': members.value.length ? 'palette' : 'empty',
  }
})
const previewItems = computed(() => {
  const image = source.value
  return image ? [{ src: image.url, label: image.file.name, alt: t('common.originalPreview', { name: image.file.name }), meta: `${image.width} × ${image.height} px` }] : []
})

function resetSource() {
  inputRevision.value++
  exportFailed.value = false
  reader?.abort()
  reader = undefined
  reading.value = false
  previewOpen.value = false
  if (source.value) URL.revokeObjectURL(source.value.url)
  source.value = null
  error.value = ''
}

async function select(files: File[]) {
  const file = files[0]
  if (!file) return
  resetSource()
  const current = new AbortController()
  reader = current
  reading.value = true
  try {
    const data = await readPaletteImage(file, current.signal)
    current.signal.throwIfAborted()
    source.value = { ...data, file, url: URL.createObjectURL(file) }
  }
  catch (cause) {
    if (current.signal.aborted) return
    error.value = cause instanceof ProcessingError && cause.message === 'tooLarge' ? 'tooLarge'
      : cause instanceof ProcessingError && cause.message === 'animated' ? 'animated'
        : cause instanceof ProcessingError && cause.message === 'unsupportedBrowser' ? 'unsupportedBrowser' : 'invalidImage'
  }
  finally {
    if (reader === current) {
      reader = undefined
      reading.value = false
    }
  }
}

function invalid({ code }: { code: 'size' | 'type' | 'count' }) {
  resetSource()
  error.value = { size: 'tooLarge', type: 'unsupportedFormat', count: 'singleImage' }[code] as ErrorKey
}

function replace(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  void select(files)
}

async function remove() {
  resetSource()
  await nextTick()
  pickerArea.value?.querySelector('button')?.focus()
}

watch([source, count, ignoreWhite], async ([image, size, excludeWhite], _previous, onCleanup) => {
  extracting.value = Boolean(image)
  palette.value = []
  if (!image) return
  execution.value = { id: (execution.value?.id ?? 0) + 1, revision: inputRevision.value, count: size, ignoreWhite: excludeWhite }
  exportFailed.value = false
  error.value = ''
  const current = new AbortController()
  onCleanup(() => current.abort())
  try {
    const result = await extractPalette(image.pixels, size, excludeWhite, current.signal)
    if (!current.signal.aborted) palette.value = result
  }
  catch {
    if (!current.signal.aborted) error.value = 'extractFailed'
  }
  finally {
    if (!current.signal.aborted) extracting.value = false
  }
}, { flush: 'sync' })

function code(color: PaletteColor) { return formatColor(color, format.value) }

async function copyCodes(colors: readonly PaletteColor[]) {
  if (!colors.length || colors.some(color => !palette.value.includes(color))) return
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard is unavailable')
    await navigator.clipboard.writeText(colors.map(code).join('\n'))
    toast.add({ title: copy.value.copied, color: 'success', icon: 'i-lucide-check' })
  }
  catch {
    toast.add({ title: copy.value.errors.clipboard, color: 'error' })
  }
}

function releaseDownload(url: string) {
  clearTimeout(downloads.get(url))
  downloads.delete(url)
  URL.revokeObjectURL(url)
}

async function save(kind: ExportFormat) {
  const image = source.value
  const colors = palette.value
  if (!image || !colors.length || exporting.value) return
  if (isAgentMode.value && agentState.value !== 'completed') return
  exportFailed.value = false
  exporting.value = true
  try {
    const blob = await paletteBlob(colors, kind)
    if (source.value !== image || palette.value !== colors) return
    const url = URL.createObjectURL(blob)
    downloads.set(url, setTimeout(() => releaseDownload(url), 60_000))
    const link = document.createElement('a')
    link.href = url
    link.download = paletteFilename(image.file.name, kind)
    document.body.append(link)
    try { link.click() }
    finally { link.remove() }
  }
  catch {
    if (source.value === image && palette.value === colors) {
      exportFailed.value = true
      toast.add({ title: copy.value.errors.exportFailed, color: 'error' })
    }
  }
  finally { exporting.value = false }
}

function dispose() {
  mounted.value = false
  resetSource()
  for (const url of downloads.keys()) releaseDownload(url)
}
useAgentDocument(dispose)
onMounted(() => { mounted.value = true })
onBeforeUnmount(dispose)
</script>

<template>
  <TransformToolPage
    :title="guide.heading" :description="tool.description" :category-name="category.name" category-path="/image-tools"
    data-agent-tool="palette-extractor"
    :data-agent-version="agentContractVersion"
    :data-agent-mode="mode"
    :data-agent-state="agentState"
    :data-agent-error="agentError"
    :data-agent-input-revision="inputRevision"
    :data-agent-input-type="source?.mimeType"
    :data-agent-input-width="source?.width"
    :data-agent-input-height="source?.height"
    :data-agent-execution-id="execution?.id ?? 0"
    :data-agent-execution-revision="execution?.revision"
    :data-agent-effective-count="source ? count : undefined"
    :data-agent-effective-ignore-white="source ? ignoreWhite : undefined"
    :data-agent-effective-format="source ? format : undefined"
    v-bind="resultBinding"
  >
    <div v-if="!source" ref="pickerArea" class="palette-entry" :aria-busy="reading">
      <FilePicker
        :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
        :accept="PALETTE_ACCEPT" :max-file-size="PALETTE_MAX_BYTES" :primary-text="copy.upload"
        :detail-text="copy.formatsHint" @select="select" @invalid="invalid"
      />
      <p v-if="reading" class="palette-status" role="status">{{ copy.reading }}</p>
      <p v-if="error" data-agent-id="input-error" class="palette-error" role="alert">{{ copy.errors[error] }}</p>
    </div>

    <div v-else class="palette-workspace">
      <section class="palette-source">
        <h2>{{ copy.source }}</h2>
        <div class="palette-preview">
          <button type="button" class="tool-page-zoom" :aria-label="t('common.originalPreview', { name: source.file.name })" @click="previewOpen = true">
            <ImageLoader :src="source.url" alt="" fit="contain" />
          </button>
        </div>
        <div class="palette-file">
          <strong>{{ source.file.name }}</strong>
          <p>{{ source.width }} × {{ source.height }} px</p>
        </div>
        <input ref="replacement" data-agent-id="replace-input" type="file" hidden :accept="PALETTE_ACCEPT" @change="replace">
        <div class="palette-actions">
          <button data-agent-id="replace" type="button" class="tool-page-button tool-page-button-quiet" @click="replacement?.click()">{{ t('common.replaceImage') }}</button>
          <button data-agent-id="remove" type="button" class="tool-page-button tool-page-button-quiet" @click="remove">{{ copy.remove }}</button>
        </div>
      </section>

      <section :data-agent-id="agentState === 'completed' ? 'result' : undefined" v-bind="resultBinding" class="palette-inspector" :aria-busy="extracting">
        <div class="palette-settings">
          <label>{{ copy.count }}<select v-model="count" data-agent-id="color-count"><option v-for="value in colorCounts" :key="value" :value="value">{{ value }}</option></select></label>
          <label>{{ copy.format }}<select v-model="format" data-agent-id="color-format"><option v-for="value in colorFormats" :key="value" :value="value">{{ value.toUpperCase() }}</option></select></label>
          <label class="palette-filter"><input v-model="ignoreWhite" data-agent-id="ignore-white" type="checkbox">{{ copy.ignoreWhite }}</label>
        </div>
        <p v-if="extracting" data-agent-id="extracting" class="palette-status" role="status">{{ copy.extracting }}</p>
        <p v-else-if="error" data-agent-id="extract-error" class="palette-error" role="alert">{{ copy.errors[error] }}</p>
        <template v-else-if="dominant">
          <h2>{{ copy.dominant }}</h2>
          <button
            type="button" class="palette-swatch palette-dominant" :style="{ backgroundColor: dominant.hex, color: inkColor(dominant) }"
            :aria-label="t('pages.palette.copyColor', { color: code(dominant) })" @click="copyCodes([dominant])"
          >
            <span>{{ code(dominant) }}</span><UIcon name="i-lucide-copy" aria-hidden="true" />
          </button>
          <h2>{{ copy.result }}</h2>
          <ul data-agent-id="palette-list" class="palette-grid">
            <li v-for="member in members" :key="member.color.hex">
              <button
                type="button" class="palette-swatch" :style="{ backgroundColor: member.color.hex, color: inkColor(member.color) }"
                :aria-label="t('pages.palette.copyColor', { color: code(member.color) })" @click="copyCodes([member.color])"
              >
                <span :data-agent-member="member.id">{{ code(member.color) }}</span><UIcon name="i-lucide-copy" aria-hidden="true" />
              </button>
            </li>
          </ul>
          <div class="palette-actions">
            <button type="button" class="tool-page-button tool-page-button-primary" @click="copyCodes(palette)">{{ copy.copyAll }}</button>
            <button
              v-for="kind in exportFormats" :key="kind" :data-agent-id="`download-${kind}`" v-bind="resultBinding"
              type="button" class="tool-page-button tool-page-button-quiet" :disabled="exporting" @click="save(kind)"
            >
              {{ t('pages.palette.export', { format: kind.toUpperCase() }) }}
            </button>
          </div>
        </template>
        <p v-else data-agent-id="empty" class="palette-status" role="status">{{ ignoreWhite ? copy.noColorFiltered : copy.noColor }}</p>
      </section>
    </div>
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems" />

    <ToolsFacts v-if="!isAgentMode" id="palette-extractor" />
    <div v-if="!isAgentMode" class="palette-guide">
      <section>
        <h2>{{ guide.howTitle }}</h2>
        <ol><li v-for="step in guide.steps" :key="step">{{ step }}</li></ol>
      </section>
      <section><h2>{{ guide.formatsTitle }}</h2><p>{{ guide.formatsBody }}</p></section>
      <section><h2>{{ guide.methodTitle }}</h2><p>{{ guide.methodBody }}</p></section>
      <section>
        <h2>{{ guide.faqTitle }}</h2>
        <dl><div v-for="item in guide.faq" :key="item.question"><dt>{{ item.question }}</dt><dd>{{ item.answer }}</dd></div></dl>
      </section>
      <section>
        <h2>{{ guide.related }}</h2>
        <ul><li v-for="item in related" :key="item.id"><NuxtLink :to="localePath(item.url)">{{ item.name }}</NuxtLink></li></ul>
      </section>
    </div>
  </TransformToolPage>
</template>

<style scoped>
.palette-entry { width: 100%; max-width: 960px; margin-inline: auto; }
.palette-workspace { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); align-items: start; gap: 24px; }
.palette-source, .palette-inspector { min-width: 0; display: grid; gap: 12px; overflow-wrap: anywhere; }
.palette-workspace h2, .palette-guide h2 { margin: 0; color: var(--color-on-surface); font-size: 17px; font-weight: 600; line-height: 1.4; }
.palette-inspector { padding: 16px; border: 1px solid var(--color-outline-variant); border-radius: 17px; background: var(--color-surface-container-lowest); }
.palette-preview { height: 360px; overflow: hidden; border: 1px solid var(--color-outline-variant); border-radius: 17px; background: var(--color-surface-container-low); }
.palette-preview .tool-page-zoom { height: 100%; }
.palette-preview :deep(.image-loader) { height: 100%; }
.palette-file strong { font-size: 13px; font-weight: 600; }
.palette-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.palette-settings { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; }
.palette-settings label { display: grid; gap: 5px; min-width: 0; font-size: 13px; font-weight: 500; }
.palette-settings select { min-width: 0; min-height: 44px; padding-inline: 8px; border: 1px solid var(--color-outline-variant); border-radius: 8px; background: var(--color-surface-container-low); }
.palette-settings .palette-filter { grid-column: 1 / -1; display: flex; align-items: center; min-height: 44px; gap: 8px; }
.palette-filter input { width: 17px; height: 17px; flex: 0 0 17px; accent-color: var(--color-primary-container); }
.palette-status, .palette-error { padding-block: 7px; }
.palette-error { color: var(--color-error) !important; }
.palette-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 110px), 1fr)); gap: 8px; margin: 0; padding: 0; list-style: none; }
.palette-swatch { display: flex; justify-content: space-between; align-items: end; gap: 6px; width: 100%; min-height: 83px; padding: 9px; border: 1px solid rgb(15 23 42 / 18%); border-radius: 10px; text-align: start; cursor: copy; }
.palette-swatch span { font: 600 11px/1.5 ui-monospace, monospace; overflow-wrap: anywhere; user-select: text; }
.palette-swatch .iconify { width: 14px; height: 14px; flex: 0 0 14px; }
.palette-swatch:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.palette-dominant { min-height: 94px; padding: 14px; }
.palette-dominant span { font-size: 14px; }
.palette-guide { display: grid; gap: 22px; margin-top: 28px; padding-top: 24px; border-top: 1px solid var(--color-outline-variant); overflow-wrap: anywhere; }
.palette-guide h2 { margin-bottom: 8px; }
.palette-guide ol { list-style: decimal; padding-inline-start: 20px; }
.palette-guide dl { display: grid; gap: 12px; }
.palette-guide li, .palette-guide dt, .palette-guide dd { font-size: 13px; line-height: 1.6; }
.palette-guide dt { font-weight: 600; }
.palette-guide dd { margin: 4px 0 0; color: var(--color-secondary); }
.palette-guide ul { display: flex; flex-wrap: wrap; gap: 6px 20px; margin: 0; padding: 0; list-style: none; }
.palette-guide a { color: var(--color-primary); text-decoration: underline; text-underline-offset: 2px; }
@media (max-width: 767px) {
  .palette-workspace { grid-template-columns: minmax(0, 1fr); gap: 18px; }
  .palette-preview { height: clamp(220px, 70vw, 360px); }
}
</style>
