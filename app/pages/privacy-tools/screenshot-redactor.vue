<script setup lang="ts">
import type { PreviewImage } from '~/components/image/types'
import ScreenshotRedactorCanvas from '~/components/privacy/ScreenshotRedactorCanvas.vue'
import { ProcessingError } from '~/processing/errors'
import { formatImageBytes, readCompressionImageMetadata } from '~/processing/image-compression/image'
import type { CompressionImageMetadata, ImageCompressionMimeType } from '~/processing/image-compression/types'
import { canRedo, canUndo, commitRegions, emptyHistory, redoRegions, redactedFilename, undoRegions } from '~/processing/screenshot-redactor/geometry'
import type { RegionHistory } from '~/processing/screenshot-redactor/geometry'
import { toRedactionError } from '~/processing/screenshot-redactor/messages'
import { ScreenshotRedactionProcessor } from '~/processing/screenshot-redactor/processor'
import type { RedactionMode, RedactionRegion, ScreenshotRedactionResult } from '~/processing/screenshot-redactor/types'

definePageMeta({ layout: 'default' })
const { t, localePath } = useI18n()
const tool = useLocalizedTool('screenshot-redactor')
const { localizedTools } = useLocalizedTools()
const faceBlur = computed(() => localizedTools.value.find(item => item.id === 'face-blur'))
const category = useCategoryCopy('privacy-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
useBreadcrumbStructuredData(() => [
  { name: t('common.home'), path: localePath('/') },
  { name: category.value.name, path: localePath('/privacy-tools') },
  { name: tool.value.name, path: localePath('/privacy-tools/screenshot-redactor') },
])
const userMessage = useUserMessage()

const processor = new ScreenshotRedactionProcessor()
const file = shallowRef<File | null>(null)
const metadata = shallowRef<CompressionImageMetadata | null>(null)
const history = ref<RegionHistory>(emptyHistory())
const selectedId = ref<string | null>(null)
const mode = ref<RedactionMode>('solid')
const result = shallowRef<ScreenshotRedactionResult | null>(null)
const resultUrl = ref('')
const resultName = ref('')
const previewOpen = ref(false)
const reading = ref(false)
const showReading = ref(false)
const exporting = ref(false)
const exportMessage = ref('')
const error = ref('')
const notice = ref('')
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const editor = useTemplateRef<{ cancelDrawing: () => boolean }>('editor')

let readController: AbortController | undefined
let exportController: AbortController | undefined
let readGeneration = 0
let exportGeneration = 0
let regionCounter = 0
let readingTimer: ReturnType<typeof setTimeout> | undefined
let downloadTimer: ReturnType<typeof setTimeout> | undefined
let downloadUrl = ''

const regions = computed(() => history.value.present)
const formatName = computed(() => metadata.value ? formatLabel(metadata.value.mimeType) : '')
const canExport = computed(() => regions.value.length > 0 && !exporting.value && !reading.value)
const modeGuidance = computed(() => {
  if (mode.value === 'blur') return t('pages.redactor.blurGuidance')
  if (mode.value === 'pixelate') return t('pages.redactor.pixelateGuidance')
  return t('pages.redactor.solidGuidance')
})
const previewItems = computed<PreviewImage[]>(() => result.value && resultUrl.value ? [{
  id: resultUrl.value,
  src: resultUrl.value,
  alt: t('pages.redactor.alt', { name: resultName.value }),
  label: resultName.value,
  meta: `${formatLabel(result.value.mimeType)} · ${result.value.width} × ${result.value.height} · ${formatImageBytes(result.value.blob.size)}`,
}] : [])

function formatLabel(mimeType: ImageCompressionMimeType): string {
  return { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' }[mimeType]
}

function releaseDownload() {
  clearTimeout(downloadTimer)
  if (downloadUrl) URL.revokeObjectURL(downloadUrl)
  downloadUrl = ''
}

function clearResult() {
  previewOpen.value = false
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultUrl.value = ''
  result.value = null
  resultName.value = ''
}

function invalidateExport(announce: boolean) {
  const active = exporting.value
  exportGeneration += 1
  exportController?.abort()
  exportController = undefined
  processor.dispose()
  exporting.value = false
  exportMessage.value = ''
  clearResult()
  releaseDownload()
  error.value = ''
  notice.value = announce && active ? 'Export cancelled.' : ''
}

function reset() {
  readGeneration += 1
  readController?.abort()
  readController = undefined
  clearTimeout(readingTimer)
  invalidateExport(false)
  file.value = null
  metadata.value = null
  history.value = emptyHistory()
  selectedId.value = null
  mode.value = 'solid'
  reading.value = false
  showReading.value = false
  error.value = ''
  notice.value = ''
}

function remember(next: RegionHistory) {
  history.value = next
  if (selectedId.value && !next.present.some(region => region.id === selectedId.value)) selectedId.value = null
  invalidateExport(false)
}

function createId(): string {
  regionCounter += 1
  return globalThis.crypto?.randomUUID?.() ?? `region-${regionCounter}`
}

function onCreate(region: Omit<RedactionRegion, 'id'>) {
  const id = createId()
  selectedId.value = id
  remember(commitRegions(history.value, [...history.value.present, { ...region, id }]))
}

function deleteSelected() {
  if (!selectedId.value) return
  const next = history.value.present.filter(region => region.id !== selectedId.value)
  selectedId.value = null
  remember(commitRegions(history.value, next))
}

function clearRegions() {
  if (!history.value.present.length) return
  selectedId.value = null
  remember(commitRegions(history.value, []))
}

function undo() {
  if (!canUndo(history.value)) return
  remember(undoRegions(history.value))
}

function redo() {
  if (!canRedo(history.value)) return
  remember(redoRegions(history.value))
}

function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const field = target.closest('textarea, select, input')
  if (field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) return true
  return field instanceof HTMLInputElement && !['radio', 'checkbox', 'button', 'file', 'range'].includes(field.type)
}

function onKeydown(event: KeyboardEvent) {
  if (!file.value || previewOpen.value || event.defaultPrevented || event.isComposing || event.altKey) return
  const target = event.target
  if (target instanceof HTMLElement && target.closest('[role="dialog"], dialog')) return
  if (isTextField(target)) return
  const key = event.key.toLowerCase()
  if ((event.metaKey || event.ctrlKey) && key === 'z') {
    event.preventDefault()
    if (event.shiftKey) redo()
    else undo()
    return
  }
  if (event.ctrlKey && !event.metaKey && !event.shiftKey && key === 'y') {
    event.preventDefault()
    redo()
    return
  }
  if (event.key === 'Escape') {
    if (editor.value?.cancelDrawing()) {
      event.preventDefault()
      return
    }
    if (selectedId.value) {
      event.preventDefault()
      selectedId.value = null
    }
    return
  }
  if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId.value && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
    event.preventDefault()
    deleteSelected()
  }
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
  const token = readGeneration
  const current = new AbortController()
  readController = current
  reading.value = true
  readingTimer = setTimeout(() => { if (token === readGeneration) showReading.value = true }, 200)
  try {
    const info = await readCompressionImageMetadata(selected, current.signal)
    if (token !== readGeneration || current.signal.aborted) return
    metadata.value = info
    file.value = selected
  }
  catch (cause) {
    if (token !== readGeneration || current.signal.aborted) return
    error.value = toRedactionError(cause).message
  }
  finally {
    if (token === readGeneration) {
      clearTimeout(readingTimer)
      showReading.value = false
      reading.value = false
      readController = undefined
    }
  }
}

function invalidSelection(selection: { code: 'type' | 'size' | 'count' }) {
  error.value = selection.code === 'count' ? 'Choose one image at a time.' : 'Unsupported image format.'
}

function onDecoded(size: { width: number, height: number }) {
  if (!metadata.value) return
  if (metadata.value.width === size.width && metadata.value.height === size.height) return
  metadata.value = { ...metadata.value, width: size.width, height: size.height }
}

function onDecodeError() {
  reset()
  error.value = 'Unable to read this image.'
}

async function exportImage() {
  const original = file.value
  const snapshot = history.value.present.map(region => ({ ...region }))
  if (!original || !snapshot.length || exporting.value) return
  clearResult()
  releaseDownload()
  error.value = ''
  notice.value = ''
  const token = ++exportGeneration
  const current = new AbortController()
  exportController = current
  exporting.value = true
  exportMessage.value = 'Preparing image…'
  try {
    const output = await processor.process({ file: original, regions: snapshot }, {
      signal: current.signal,
      onProgress: progress => {
        if (token === exportGeneration && !current.signal.aborted) exportMessage.value = progress.message || exportMessage.value
      },
    })
    if (token !== exportGeneration || current.signal.aborted) return
    const url = URL.createObjectURL(output.blob)
    if (token !== exportGeneration || current.signal.aborted) {
      URL.revokeObjectURL(url)
      return
    }
    result.value = output
    resultUrl.value = url
    resultName.value = redactedFilename(original.name, output.mimeType)
    exportMessage.value = ''
  }
  catch (cause) {
    if (token !== exportGeneration || current.signal.aborted) return
    if (cause instanceof ProcessingError && cause.code === 'cancelled') return
    error.value = toRedactionError(cause).message
    exportMessage.value = ''
  }
  finally {
    if (token === exportGeneration) {
      exporting.value = false
      exportController = undefined
    }
  }
}

function openPreview(event: MouseEvent) {
  if (!resultUrl.value) return
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
  previewOpen.value = true
}

function downloadImage() {
  if (!result.value || !resultName.value) return
  try {
    releaseDownload()
    downloadUrl = URL.createObjectURL(result.value.blob)
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = resultName.value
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

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  reset()
})
</script>

<template>
  <div class="redactor-tool">
    <nav :aria-label="t('common.breadcrumb')" class="redactor-breadcrumb">
      <NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <NuxtLink :to="localePath('/privacy-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>
    <header class="redactor-heading">
      <h1>{{ tool.name }}</h1>
      <p>{{ tool.description }}</p>
    </header>

    <div v-if="!file" ref="pickerArea" class="redactor-entry">
      <FilePicker
        accept="image/jpeg,image/png,image/webp"
        :primary-text="t('pages.redactor.drop')"
        :multiple="false"
        :local-only="true"
        @select="selectImage"
        @invalid="invalidSelection"
      />
      <p v-if="showReading" class="redactor-status" role="status">{{ t('common.readingImage') }}</p>
      <p v-if="error" class="redactor-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error) }}</p>
    </div>

    <section v-else class="redactor-workspace" :aria-label="t('pages.redactor.workspace')">
      <div class="redactor-stage-column">
        <ScreenshotRedactorCanvas
          ref="editor"
          :file="file"
          :regions="regions"
          :selected-id="selectedId"
          :mode="mode"
          described-by="redactor-instruction"
          @create="onCreate"
          @select="selectedId = $event"
          @decoded="onDecoded"
          @error="onDecodeError"
        />
        <div class="redactor-source">
          <div class="redactor-file-row">
            <p class="redactor-filename" :title="file.name">{{ file.name }}</p>
            <button type="button" class="redactor-button redactor-button-quiet" @click="replaceImage">
              <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('common.replace') }}
            </button>
          </div>
          <p v-if="metadata" class="redactor-meta">{{ formatName }} <span aria-hidden="true">·</span> {{ metadata.width }} × {{ metadata.height }} <span aria-hidden="true">·</span> {{ formatImageBytes(file.size) }}</p>
        </div>
      </div>

      <aside class="redactor-inspector" aria-labelledby="redactor-inspector-heading">
        <h2 id="redactor-inspector-heading">{{ t('pages.redactor.redaction') }}</h2>

        <section class="redactor-section" aria-labelledby="redactor-modes-heading">
          <h3 id="redactor-modes-heading">{{ t('pages.redactor.modes') }}</h3>
          <fieldset class="redactor-modes">
            <legend class="sr-only">{{ t('pages.redactor.mode') }}</legend>
            <div class="redactor-segmented" role="radiogroup" :aria-label="t('pages.redactor.mode')">
              <label :class="{ selected: mode === 'solid' }">
                <input v-model="mode" class="sr-only" type="radio" name="screenshot-redaction-mode" value="solid">
                {{ t('pages.redactor.solid') }}
              </label>
              <label :class="{ selected: mode === 'blur' }">
                <input v-model="mode" class="sr-only" type="radio" name="screenshot-redaction-mode" value="blur">
                {{ t('pages.redactor.blur') }}
              </label>
              <label :class="{ selected: mode === 'pixelate' }">
                <input v-model="mode" class="sr-only" type="radio" name="screenshot-redaction-mode" value="pixelate">
                {{ t('pages.redactor.pixelate') }}
              </label>
            </div>
          </fieldset>
          <p class="redactor-guidance">{{ modeGuidance }}</p>
          <p id="redactor-instruction" :class="regions.length ? 'sr-only' : 'redactor-instruction'">{{ t('pages.redactor.drag') }}</p>
        </section>

        <section class="redactor-section" aria-labelledby="redactor-history-heading">
          <h3 id="redactor-history-heading">{{ t('pages.redactor.history') }}</h3>
          <div class="redactor-pair">
            <button type="button" class="redactor-button redactor-button-quiet" :disabled="!canUndo(history)" :aria-label="t('pages.redactor.undo')" @click="undo">
              <UIcon name="i-lucide-undo-2" aria-hidden="true" />{{ t('pages.redactor.undo') }}
            </button>
            <button type="button" class="redactor-button redactor-button-quiet" :disabled="!canRedo(history)" :aria-label="t('pages.redactor.redo')" @click="redo">
              <UIcon name="i-lucide-redo-2" aria-hidden="true" />{{ t('pages.redactor.redo') }}
            </button>
          </div>
        </section>

        <section class="redactor-section" aria-labelledby="redactor-selection-heading">
          <h3 id="redactor-selection-heading">{{ t('pages.redactor.selection') }}</h3>
          <div class="redactor-pair">
            <button type="button" class="redactor-button redactor-button-quiet" :disabled="!selectedId" :aria-label="t('pages.redactor.deleteRegion')" @click="deleteSelected">
              <UIcon name="i-lucide-trash-2" aria-hidden="true" />{{ t('pages.redactor.delete') }}
            </button>
            <button type="button" class="redactor-button redactor-button-quiet" :disabled="!regions.length" :aria-label="t('pages.redactor.clearAllAria')" @click="clearRegions">
              <UIcon name="i-lucide-eraser" aria-hidden="true" />{{ t('pages.redactor.clearAll') }}
            </button>
          </div>
        </section>

        <section class="redactor-section redactor-export" aria-labelledby="redactor-export-heading">
          <h3 id="redactor-export-heading">{{ t('pages.redactor.export') }}</h3>
          <div v-if="result" class="redactor-result">
            <p class="redactor-ready"><UIcon name="i-lucide-check" aria-hidden="true" />{{ t('pages.redactor.ready') }}</p>
            <p class="redactor-meta">{{ formatImageBytes(result.blob.size) }} <span aria-hidden="true">·</span> {{ t('pages.redactor.metadataRemoved') }}</p>
            <div class="redactor-pair">
              <button type="button" class="redactor-button redactor-button-quiet" @click="openPreview">{{ t('common.preview') }}</button>
              <button type="button" class="redactor-button redactor-button-secondary" @click="downloadImage">
                <UIcon name="i-lucide-download" aria-hidden="true" />{{ t('common.download') }}
              </button>
            </div>
          </div>
          <button type="button" class="redactor-button redactor-button-primary" :disabled="!canExport" :aria-busy="exporting" @click="exportImage">
            {{ exporting ? t('pages.redactor.exporting') : result ? t('pages.redactor.exportAgain') : t('pages.redactor.exportImage') }}
          </button>
          <button v-if="exporting" type="button" class="redactor-button redactor-button-quiet" @click="invalidateExport(true)">{{ t('common.cancel') }}</button>
          <div class="redactor-feedback" aria-live="polite">
            <p v-if="exporting" class="redactor-status" role="status">{{ userMessage(exportMessage) }}</p>
            <p v-else-if="notice" class="redactor-status" role="status">{{ t('pages.redactor.cancelled') }}</p>
            <p v-if="error" class="redactor-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error) }}</p>
          </div>
        </section>
      </aside>
    </section>

    <ImagePreviewer v-model:open="previewOpen" :items="previewItems">
      <template #actions>
        <button type="button" :aria-label="t('pages.redactor.download')" @click="downloadImage">
          <UIcon name="i-lucide-download" aria-hidden="true" />
        </button>
      </template>
    </ImagePreviewer>
    <ToolsFacts id="screenshot-redactor" />
    <section v-if="faceBlur" class="redactor-related">
      <h2>{{ t('tools.face-blur.content.related') }}</h2>
      <NuxtLink :to="localePath(faceBlur.url)">{{ faceBlur.name }}</NuxtLink>
      <p>{{ faceBlur.description }}</p>
    </section>
  </div>
</template>

<style scoped>
.redactor-tool { width: 100%; min-width: 0; }
.redactor-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.redactor-breadcrumb a { transition: color 180ms ease; }
.redactor-breadcrumb a:hover { color: var(--color-primary); }
.redactor-breadcrumb > .iconify { width: 13px; height: 13px; }
.redactor-heading { margin-bottom: 28px; }
.redactor-tool .redactor-heading h1 { margin: 0 0 12px; color: var(--color-on-surface); font-size: 42px; line-height: 1.12; font-weight: 700; letter-spacing: -.035em; }
.redactor-tool .redactor-heading p { margin: 0; color: var(--color-secondary); font-size: 15px; line-height: 1.6; }
.redactor-entry { max-width: 960px; margin-inline: auto; }
.redactor-related { max-width: 960px; margin: 24px auto 0; overflow-wrap: anywhere; font-size: 13px; }
.redactor-related h2 { margin-bottom: 6px; color: var(--color-on-surface); font-size: 16px; font-weight: 600; }
.redactor-related a { text-decoration: underline; }
.redactor-related p { color: var(--color-secondary); }
.redactor-workspace { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: 20px; min-width: 0; }
.redactor-stage-column, .redactor-source, .redactor-inspector { min-width: 0; }
.redactor-source { padding-top: 14px; }
.redactor-file-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; min-height: 36px; }
.redactor-filename { flex: 1 1 auto; min-width: 0; margin: 0; overflow: hidden; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.redactor-tool .redactor-meta, .redactor-tool .redactor-status, .redactor-tool .redactor-instruction, .redactor-tool .redactor-guidance { margin: 2px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.redactor-meta { font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.redactor-meta > span { margin-inline: 3px; }
.redactor-instruction { margin-top: 8px; }
.redactor-inspector { padding: 20px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 20px; background: white; box-shadow: 0 2px 8px rgb(15 23 42 / 3%); }
.redactor-tool .redactor-inspector > h2 { margin: 0 0 16px; color: var(--color-on-surface); font-size: 17px; font-weight: 600; line-height: 24px; letter-spacing: -.015em; }
.redactor-tool .redactor-inspector h3 { margin: 0 0 8px; color: var(--color-secondary); font-size: 12px; font-weight: 600; line-height: 18px; }
.redactor-section + .redactor-section { margin-top: 16px; padding-top: 16px; border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); }
.redactor-modes { min-width: 0; min-inline-size: 0; margin: 0; padding: 0; border: 0; }
.redactor-entry .redactor-error { align-items: center; }
.redactor-entry .redactor-error .iconify { margin-top: 0; }
.redactor-segmented { display: flex; gap: 3px; width: 100%; padding: 4px; border: 1px solid rgb(15 23 42 / 4%); border-radius: 12px; background: color-mix(in srgb, var(--color-background) 65%, #e8eaf0); }
.redactor-segmented label { position: relative; display: grid; place-items: center; flex: 1; min-width: 0; min-height: 36px; padding: 6px 8px; border-radius: 8px; color: var(--color-secondary); font-size: 13px; font-weight: 500; line-height: 20px; text-align: center; white-space: normal; overflow-wrap: anywhere; cursor: pointer; transition: color 180ms ease, background-color 180ms ease, box-shadow 180ms ease; }
.redactor-segmented label.selected { background: white; color: var(--color-primary); box-shadow: 0 1px 4px rgb(15 23 42 / 8%); }
.redactor-segmented label:has(input:focus-visible) { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.redactor-guidance { max-width: 36ch; }
.redactor-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.redactor-export { display: flex; flex-direction: column; align-items: stretch; gap: 8px; }
.redactor-export > h3 { margin-bottom: 0; }
.redactor-result { display: flex; flex-direction: column; gap: 8px; }
.redactor-tool .redactor-ready { display: flex; align-items: center; gap: 6px; margin: 0; color: var(--color-on-surface); font-size: 14px; font-weight: 600; line-height: 20px; }
.redactor-ready > .iconify { width: 16px; height: 16px; flex-shrink: 0; color: var(--color-primary-container); }
.redactor-tool .redactor-result .redactor-meta { margin: 0; }
.redactor-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; width: 100%; min-width: 0; min-height: 36px; padding: 8px 12px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--color-secondary); font: inherit; font-size: 13px; font-weight: 500; line-height: 20px; white-space: normal; overflow-wrap: anywhere; text-align: center; }
.redactor-source .redactor-button { width: auto; }
.redactor-button > .iconify { width: 16px; height: 16px; flex-shrink: 0; }
.redactor-button-quiet:hover:not(:disabled) { color: var(--color-on-surface); background: var(--color-surface-container-low); }
.redactor-button-secondary { color: var(--color-on-surface); background: white; border-color: color-mix(in srgb, var(--color-outline-variant) 70%, transparent); }
.redactor-button-secondary:hover:not(:disabled) { background: var(--color-surface-container-low); }
.redactor-button-primary { min-height: 40px; padding-inline: 16px; color: white; background: var(--color-primary-container); }
.redactor-button-primary:hover:not(:disabled) { background: var(--color-primary); }
.redactor-button:disabled { color: var(--color-outline); cursor: not-allowed; }
.redactor-button-secondary:disabled { background: var(--color-surface-container-low); }
.redactor-button-primary:disabled { color: color-mix(in srgb, var(--color-primary-container) 55%, white); background: color-mix(in srgb, var(--color-primary-container) 28%, white); }
.redactor-feedback:empty { display: none; }
.redactor-tool .redactor-error { display: flex; align-items: flex-start; gap: 7px; margin: 4px 0 0; color: var(--color-error); font-size: 13px; line-height: 20px; }
.redactor-entry .redactor-error, .redactor-entry .redactor-status { justify-content: center; text-align: center; }
.redactor-error .iconify { flex-shrink: 0; width: 16px; height: 16px; margin-top: 2px; }
@media (min-width: 960px) {
  .redactor-workspace { grid-template-columns: minmax(0, 1fr) 332px; column-gap: 28px; row-gap: 0; }
  .redactor-inspector { position: sticky; top: 24px; align-self: start; padding: 22px; border-radius: 22px; }
}
@media (max-width: 639px) {
  .redactor-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .redactor-tool .redactor-heading h1 { font-size: 34px; line-height: 1.15; }
  .redactor-tool .redactor-heading p { font-size: 14px; }
  .redactor-inspector { padding: 16px; border-radius: 18px; }
  .redactor-segmented label, .redactor-button { min-height: 44px; }
  .redactor-pair .redactor-button { padding-inline: 8px; }
  .redactor-file-row { align-items: flex-start; }
}
@media (prefers-reduced-motion: reduce) {
  .redactor-breadcrumb a, .redactor-segmented label, .redactor-button { transition: none; }
}
</style>
