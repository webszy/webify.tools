<script setup lang="ts">
import TransformToolLayout, { type TransformStatus } from '~/components/tools/TransformToolLayout.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { ProcessingError } from '~/processing/errors'
import { QR_PNG_SIZE, renderQr } from '~/processing/qr-generator/render'
import { QR_TEXT_FILE_MAX_BYTES, applyTextareaEdit, readQrTextFile, sourceOffset, textareaValue } from '~/processing/qr-generator/text'

definePageMeta({ layout: 'default' })
const { t, messages } = useI18n()
const tool = computed(() => messages.value.tools['qr-generator'])
const category = useCategoryCopy('image-tools')
const copy = computed(() => tool.value.ui)
const content = computed(() => tool.value.content)
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })
const toast = useToast()

type QrFormat = 'png' | 'svg'
type FileError = 'type' | 'size' | 'count' | 'readFailed'
type GenerationError = 'tooLong' | 'invalidText' | 'canvasUnavailable' | 'generationFailed'
const source = ref('')
const editor = useTemplateRef<HTMLTextAreaElement>('editor')
const editorId = useId()
const uploadHintId = useId()
const fileError = ref<FileError>()
const generationError = ref<GenerationError>()
const reading = ref(false)
const generating = ref(false)
const result = shallowRef<{ png: Blob, svg: Blob, previewUrl: string }>()
const previewOpen = ref(false)
let fileRequest = 0
let timer: ReturnType<typeof setTimeout> | undefined
let generation: AbortController | undefined
const downloadTimers = new Map<string, ReturnType<typeof setTimeout>>()

const editorValue = computed({
  get: () => textareaValue(source.value),
  set: edited => replaceText(applyTextareaEdit(source.value, edited)),
})
const activeResult = computed(() => reading.value ? undefined : result.value)
const previewItems = computed(() => activeResult.value ? [{ src: activeResult.value.previewUrl, alt: copy.value.previewAlt }] : [])
const status = computed<TransformStatus>(() => reading.value || generating.value ? 'processing' : activeResult.value ? 'success' : 'idle')
const previewMessage = computed(() => {
  if (reading.value) return copy.value.reading
  if (generating.value) return copy.value.generating
  if (activeResult.value) return copy.value.ready
  return generationError.value ? copy.value.unavailable : copy.value.empty
})

function resetGeneration() {
  clearTimeout(timer)
  generation?.abort()
  previewOpen.value = false
  if (result.value) URL.revokeObjectURL(result.value.previewUrl)
  result.value = undefined
}

async function generate(value: string, signal: AbortSignal) {
  try {
    const images = await renderQr(value, signal)
    if (signal.aborted) return
    result.value = { ...images, previewUrl: URL.createObjectURL(images.png) }
  }
  catch (error) {
    if (signal.aborted) return
    const code = error instanceof ProcessingError ? error.message : ''
    generationError.value = code === 'tooLong' || code === 'invalidText' || code === 'canvasUnavailable' ? code : 'generationFailed'
  }
  finally {
    if (!signal.aborted) generating.value = false
  }
}

function replaceText(value: string) {
  fileRequest++
  reading.value = false
  fileError.value = undefined
  resetGeneration()
  generationError.value = undefined
  source.value = value
  generating.value = value.length > 0
  if (!value) return
  generation = new AbortController()
  const { signal } = generation
  timer = setTimeout(() => { void generate(value, signal) }, 250)
}

function pasteText(event: ClipboardEvent) {
  const value = event.clipboardData?.getData('text/plain')
  const element = editor.value
  if (!value || !element || (!value.includes('\r') && !source.value.includes('\r'))) return
  event.preventDefault()
  const start = element.selectionStart
  const end = element.selectionEnd
  const text = source.value
  replaceText(text.slice(0, sourceOffset(text, start)) + value + text.slice(sourceOffset(text, end)))
  const caret = start + textareaValue(value).length
  void nextTick(() => element.setSelectionRange(caret, caret))
}

function clear() {
  replaceText('')
  editor.value?.focus()
}

async function selectFile(files: File[]) {
  const file = files[0]
  if (!file) return
  const request = ++fileRequest
  reading.value = true
  fileError.value = undefined
  previewOpen.value = false
  try {
    const text = await readQrTextFile(file)
    if (request === fileRequest) replaceText(text)
  }
  catch {
    if (request === fileRequest) {
      reading.value = false
      fileError.value = 'readFailed'
    }
  }
}

function invalidFile({ code }: { code: 'type' | 'size' | 'count' }) {
  fileRequest++
  reading.value = false
  fileError.value = code
}

function openPreview(event: MouseEvent) {
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
  previewOpen.value = true
}

function releaseDownload(url: string) {
  clearTimeout(downloadTimers.get(url))
  URL.revokeObjectURL(url)
  downloadTimers.delete(url)
}

function download(format: QrFormat) {
  const current = activeResult.value
  if (!current) return
  let url = ''
  try {
    url = URL.createObjectURL(current[format])
    const link = document.createElement('a')
    link.href = url
    link.download = `qr-code.${format}`
    document.body.append(link)
    try { link.click() }
    finally { link.remove() }
    downloadTimers.set(url, setTimeout(() => releaseDownload(url), 60_000))
  }
  catch {
    if (url) releaseDownload(url)
    toast.add({ title: copy.value.downloadFailed, color: 'error' })
  }
}

onBeforeUnmount(() => {
  fileRequest++
  resetGeneration()
  for (const url of downloadTimers.keys()) releaseDownload(url)
})
</script>

<template>
  <TransformToolPage
    :title="content.heading"
    :description="tool.description"
    :category-name="category.name"
    category-path="/image-tools"
  >
    <p class="qr-privacy">
      <UIcon name="i-lucide-shield-check" aria-hidden="true" />{{ copy.privacy }}
    </p>
    <TransformToolLayout :input-label="copy.input" :output-label="copy.preview" :status="status">
      <template #input>
        <label class="sr-only" :for="editorId">{{ copy.input }}</label>
        <textarea
          :id="editorId"
          ref="editor"
          v-model="editorValue"
          class="qr-editor"
          :placeholder="copy.placeholder"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          translate="no"
          @paste="pasteText"
        />
      </template>
      <template #input-meta>
        <div class="qr-actions">
          <FilePicker
            accept=".txt"
            :max-file-size="QR_TEXT_FILE_MAX_BYTES"
            @select="selectFile"
            @invalid="invalidFile"
          >
            <template #trigger="{ choose }">
              <button type="button" class="tool-page-button tool-page-button-quiet" :aria-describedby="uploadHintId" @click="choose">
                <UIcon name="i-lucide-upload" aria-hidden="true" />{{ copy.upload }}
              </button>
            </template>
          </FilePicker>
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!source && !reading && !fileError" @click="clear">
            {{ t('common.clear') }}
          </button>
        </div>
        <p :id="uploadHintId" class="tool-page-file-meta">{{ copy.fileHint }}</p>
        <p v-if="fileError" class="qr-error" role="alert">{{ copy.fileErrors[fileError] }}</p>
      </template>
      <template #output>
        <div class="tool-page-stage">
          <button v-if="activeResult" type="button" class="tool-page-zoom qr-preview" :aria-label="copy.enlarge" @click="openPreview">
            <ImageLoader :src="activeResult.previewUrl" :alt="copy.previewAlt" fit="contain" />
          </button>
          <div v-else class="tool-page-placeholder">
            <UIcon name="i-lucide-qr-code" class="tool-page-placeholder-icon" aria-hidden="true" />
            <p>{{ previewMessage }}</p>
          </div>
          <p class="sr-only" role="status">{{ previewMessage }}</p>
        </div>
      </template>
      <template #output-meta>
        <div class="qr-actions">
          <button type="button" class="tool-page-button tool-page-button-primary" :disabled="!activeResult" @click="download('png')">
            <UIcon name="i-lucide-download" aria-hidden="true" />{{ copy.downloadPng }}
          </button>
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!activeResult" @click="download('svg')">
            {{ copy.downloadSvg }}
          </button>
        </div>
        <p class="tool-page-file-meta">PNG {{ QR_PNG_SIZE }} × {{ QR_PNG_SIZE }} px</p>
        <p v-if="generationError" class="qr-error" role="alert">{{ copy.generationErrors[generationError] }}</p>
        <button
          v-if="generationError === 'generationFailed' || generationError === 'canvasUnavailable'"
          type="button"
          class="tool-page-button tool-page-button-quiet"
          @click="replaceText(source)"
        >
          {{ t('common.tryAgain') }}
        </button>
      </template>
    </TransformToolLayout>

    <section class="qr-guide">
      <h2>{{ content.howTitle }}</h2>
      <ol><li v-for="step in content.steps" :key="step">{{ step }}</li></ol>
      <h2>{{ content.inputsTitle }}</h2>
      <p>{{ content.inputsBody }}</p>
      <h2>{{ content.formatsTitle }}</h2>
      <p>{{ content.formatsBody }}</p>
    </section>
    <ToolsFacts id="qr-generator" :omit="['how']" />
    <section class="qr-guide">
      <h2>{{ content.faqTitle }}</h2>
      <details v-for="item in content.faq" :key="item.question">
        <summary>{{ item.question }}</summary>
        <p>{{ item.answer }}</p>
      </details>
    </section>
    <ToolsGuide id="qr-generator" />
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems" />
  </TransformToolPage>
</template>

<style scoped>
.qr-editor {
  display: block;
  width: 100%;
  height: 100%;
  padding: 18px;
  border: 0;
  border-radius: inherit;
  background: transparent;
  color: var(--color-on-surface);
  font: inherit;
  font-size: 16px;
  line-height: 1.55;
  resize: none;
  overflow-wrap: anywhere;
}
.qr-editor::placeholder { color: var(--color-secondary); }
.qr-editor:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: -2px; }
.qr-preview :deep(img) { image-rendering: pixelated; }
.qr-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 4px; }
.qr-actions :deep(.file-picker) { width: auto; max-width: 100%; }
.qr-actions :deep(.tool-page-button:focus-visible) { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.qr-actions .tool-page-button-quiet { border-color: var(--color-outline-variant); }
p.qr-error { margin-top: 8px; color: var(--color-error); overflow-wrap: anywhere; }
p.qr-privacy { display: flex; align-items: center; gap: 6px; margin: -12px 0 20px; }
.qr-privacy .iconify { flex: 0 0 16px; width: 16px; height: 16px; }
.qr-guide { margin-top: 32px; overflow-wrap: anywhere; }
.qr-guide h2 { margin: 24px 0 12px; font-size: 20px; font-weight: 600; line-height: 1.4; }
.qr-guide ol { display: grid; gap: 6px; padding-inline-start: 24px; list-style: decimal; color: var(--color-secondary); font-size: 13px; line-height: 1.6; }
.qr-guide details { padding-block: 12px; border-bottom: 1px solid var(--color-outline-variant); }
.qr-guide summary { cursor: pointer; font-size: 14px; font-weight: 500; line-height: 1.6; }
.qr-guide details p { margin-top: 8px; }
</style>
