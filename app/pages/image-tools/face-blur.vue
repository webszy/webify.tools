<script setup lang="ts">
import ToolStory from '~/components/tools/ToolStory.vue'
import FaceBlurEditor from '~/components/image/FaceBlurEditor.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { ProcessingError } from '~/processing/errors'
import { FaceDetectionSession, type DetectionStage } from '~/processing/face-blur/detect'
import { FACE_BLUR_ACCEPT, FACE_BLUR_MAX_BYTES, MAX_AREAS, readFaceBlurImage, type BlurStyle, type FaceArea, type FaceBlurImage, type OutputFormat } from '~/processing/face-blur/image'
import { exportFaceBlur, faceBlurFilename } from '~/processing/face-blur/render'
import { formatImageBytes } from '~/processing/image-compression/image'
import type { NormalizedRect } from '~/processing/screenshot-redactor/geometry'

definePageMeta({ key: 'face-blur' })

const { messages, t, tp } = useI18n()
const tool = useLocalizedTool('face-blur')
const category = useCategoryCopy('image-tools')
const copy = computed(() => messages.value.pages.faceBlur)
const guide = computed(() => messages.value.tools['face-blur'].content)
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })

const styles = ['blur', 'pixelate', 'solid'] as const
const formats = { 'image/png': 'PNG', 'image/jpeg': 'JPEG', 'image/webp': 'WebP' } as const
const source = shallowRef<FaceBlurImage | null>(null)
const areas = shallowRef<FaceArea[]>([])
let detected: FaceArea[] = []
let nextAreaId = 0
const active = ref<number | null>(null)
const reading = ref(false)
const stage = ref<DetectionStage | null>(null)
const detectionFailed = ref<DetectionStage | null>(null)
const detectionCount = ref<number | null>(null)
const before = ref(false)
const drawing = ref(false)
const style = ref<BlurStyle>('blur')
const strength = ref(75)
const format = ref<OutputFormat>('original')
const quality = ref(92)
const exporting = ref(false)
const exportChanged = ref(false)
const previewFailed = ref(false)
type ErrorKey = keyof typeof copy.value.errors
const error = ref<ErrorKey | null>(null)
const entry = useTemplateRef('entry')
const replacement = useTemplateRef('replacement')
const toast = useToast()
const detector = new FaceDetectionSession()
let loadRequest: AbortController | undefined
let detectionRequest: AbortController | undefined
let exportRequest: AbortController | undefined
const downloads = new Map<string, ReturnType<typeof setTimeout>>()
const selectedCount = computed(() => areas.value.filter(area => area.selected).length)
const manualCount = computed(() => areas.value.filter(area => area.kind === 'manual').length)
const outputType = computed(() => format.value === 'original' ? source.value?.mimeType : format.value)
const settings = computed(() => ({ style: style.value, strength: strength.value }))
watch([areas, settings, outputType, quality], () => {
  if (!exportRequest) return
  exportRequest.abort()
  exportRequest = undefined
  exporting.value = false
  exportChanged.value = true
}, { flush: 'sync' })
const areaLabel = (area: FaceArea, index: number) => t(area.kind === 'face' ? 'pages.faceBlur.faceNumber' : 'pages.faceBlur.areaNumber', { count: index + 1 })

function defaultSettings() {
  areas.value = detected.slice()
  active.value = null
  before.value = false
  drawing.value = false
  style.value = 'blur'
  strength.value = 75
  format.value = 'original'
  quality.value = 92
  error.value = null
}

function releaseDownload(url: string) {
  clearTimeout(downloads.get(url))
  downloads.delete(url)
  URL.revokeObjectURL(url)
}

function clear() {
  loadRequest?.abort()
  detectionRequest?.abort()
  exportRequest?.abort()
  loadRequest = detectionRequest = exportRequest = undefined
  source.value?.dispose()
  source.value = null
  reading.value = false
  stage.value = null
  detectionFailed.value = null
  detectionCount.value = null
  previewFailed.value = false
  exporting.value = false
  exportChanged.value = false
  detected = []
  defaultSettings()
}

async function choose(files: File[]) {
  if (files.length !== 1) {
    if (files.length > 1) invalid({ code: 'count' })
    return
  }
  const file = files[0]!
  clear()
  const request = new AbortController()
  loadRequest = request
  reading.value = true
  try {
    const image = await readFaceBlurImage(file, request.signal)
    if (request.signal.aborted || loadRequest !== request) {
      image.dispose()
      return
    }
    source.value = image
    void detectAgain()
  }
  catch (cause) {
    if (request.signal.aborted) return
    error.value = cause instanceof ProcessingError && cause.message === 'tooLarge' ? 'tooLarge'
      : cause instanceof ProcessingError && cause.message === 'animated' ? 'animated' : 'invalid'
  }
  finally {
    if (loadRequest === request) {
      loadRequest = undefined
      reading.value = false
    }
  }
}

function invalid({ code }: { code: 'type' | 'count' | 'size' }) {
  loadRequest?.abort()
  loadRequest = undefined
  reading.value = false
  error.value = code === 'size' ? 'tooLarge' : code === 'count' ? 'count' : 'invalid'
}

function replace(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  void choose(files)
}

async function remove() {
  clear()
  await nextTick()
  entry.value?.querySelector('button')?.focus()
}

async function detectAgain() {
  const image = source.value
  if (!image || stage.value) return
  const request = new AbortController()
  detectionRequest = request
  stage.value = 'model'
  detectionFailed.value = null
  try {
    const boxes = await detector.detect(image, request.signal, (value) => {
      if (detectionRequest === request) stage.value = value
    })
    if (detectionRequest !== request) return
    detected = boxes.map(rect => ({ ...rect, id: ++nextAreaId, kind: 'face', selected: true }))
    detectionCount.value = detected.length
    const manual = areas.value.filter(area => area.kind === 'manual')
    areas.value = [...detected, ...manual]
    if (!manual.some(area => area.id === active.value)) active.value = null
  }
  catch (cause) {
    if (detectionRequest !== request) return
    detectionFailed.value = cause instanceof ProcessingError && cause.message === 'model' ? 'model' : 'detection'
  }
  finally {
    if (detectionRequest === request) {
      detectionRequest = undefined
      stage.value = null
    }
  }
}

function updateArea(id: number, changes: Partial<FaceArea>) {
  areas.value = areas.value.map(area => area.id === id ? { ...area, ...changes } : area)
  active.value = id
}

function toggleArea(id: number) {
  const area = areas.value.find(region => region.id === id)
  if (area) updateArea(id, { selected: !area.selected })
}

function selectAll(selected: boolean) {
  areas.value = areas.value.map(area => ({ ...area, selected }))
}

function addArea(rect: NormalizedRect) {
  drawing.value = false
  if (manualCount.value >= MAX_AREAS) return
  const id = ++nextAreaId
  areas.value = [...areas.value, { ...rect, id, kind: 'manual', selected: true }]
  active.value = id
}

function removeArea(id: number) {
  areas.value = areas.value.filter(area => area.id !== id || area.kind !== 'manual')
  if (active.value === id) active.value = null
}

function showOriginal(original: boolean) {
  before.value = original
  drawing.value = false
}

function startDrawing() {
  before.value = false
  drawing.value = !drawing.value
}

async function download() {
  const image = source.value
  const type = outputType.value
  if (!image || !type || exporting.value || !selectedCount.value || previewFailed.value || stage.value || drawing.value) return
  const request = new AbortController()
  exportRequest = request
  exporting.value = true
  exportChanged.value = false
  error.value = null
  const selection = areas.value
  const effect = settings.value
  const outputQuality = quality.value
  try {
    await new Promise(resolve => setTimeout(resolve, 40))
    if (request.signal.aborted) return
    const blob = await exportFaceBlur(image, selection, effect, type, outputQuality, request.signal)
    if (exportRequest !== request) return
    const url = URL.createObjectURL(blob)
    downloads.set(url, setTimeout(() => releaseDownload(url), 60_000))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = faceBlurFilename(image.file.name, type)
    anchor.click()
    toast.add({ title: copy.value.downloadReady, icon: 'i-lucide-download' })
  }
  catch (cause) {
    if (exportRequest === request) error.value = cause instanceof ProcessingError && cause.message === 'format' ? 'format' : 'encode'
  }
  finally {
    if (exportRequest === request) {
      exportRequest = undefined
      exporting.value = false
    }
  }
}

onBeforeUnmount(() => {
  clear()
  detector.dispose()
  for (const url of downloads.keys()) releaseDownload(url)
})
</script>

<template>
  <TransformToolPage :title="guide.heading" :description="tool.description" :category-name="category.name" category-path="/image-tools">
    <div v-if="!source" ref="entry" class="face-entry" :aria-busy="reading">
      <FilePicker
        :accept="FACE_BLUR_ACCEPT" :max-file-size="FACE_BLUR_MAX_BYTES" :primary-text="copy.upload"
        :detail-text="copy.inputHint" :trust-text="copy.local" @select="choose" @invalid="invalid"
      />
      <p v-if="reading" class="face-notice" role="status">{{ t('common.readingImage') }}</p>
      <p v-if="error" class="face-notice face-error" role="alert">{{ copy.errors[error] }}</p>
    </div>

    <div v-else class="face-workspace">
      <section class="face-preview">
        <div class="face-toolbar">
          <h2>{{ copy.preview }}</h2>
          <div class="face-actions">
            <button type="button" class="tool-page-button tool-page-button-quiet" :aria-pressed="before" @click="showOriginal(true)">{{ copy.before }}</button>
            <button type="button" class="tool-page-button tool-page-button-quiet" :aria-pressed="!before" @click="showOriginal(false)">{{ copy.after }}</button>
            <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="exporting" @click="defaultSettings">{{ copy.reset }}</button>
          </div>
        </div>
        <FaceBlurEditor
          :source="source" :areas="areas" :active="active" :before="before" :drawing="drawing" :settings="settings"
          @activate="active = $event" @toggle="toggleArea" @adjust="updateArea" @add="addArea" @cancel="drawing = false" @preview-error="previewFailed = $event"
        />
        <div class="face-file">
          <div>
            <strong>{{ source.file.name }}</strong>
            <p>{{ source.width }} × {{ source.height }} px · {{ formatImageBytes(source.file.size) }}</p>
          </div>
          <div class="face-actions">
            <input ref="replacement" type="file" hidden :accept="FACE_BLUR_ACCEPT" @change="replace">
            <button type="button" class="tool-page-button tool-page-button-quiet" @click="replacement?.click()">{{ t('common.replaceImage') }}</button>
            <button type="button" class="tool-page-button tool-page-button-quiet" @click="remove">{{ copy.remove }}</button>
          </div>
        </div>
        <p v-if="previewFailed" class="face-error" role="alert">{{ copy.errors.preview }}</p>
        <p v-if="drawing" role="status">{{ copy.drawHint }}</p>
        <p class="face-privacy"><UIcon name="i-lucide-shield-check" aria-hidden="true" /> {{ copy.local }}</p>
      </section>

      <section class="face-inspector" :aria-label="copy.settings">
        <div class="face-settings-section">
          <h2>{{ copy.detection }}</h2>
          <p v-if="stage" role="status">{{ copy.stages[stage] }}</p>
          <p v-else-if="detectionCount !== null" role="status">{{ tp('pages.faceBlur.found', detectionCount) }}</p>
          <p v-if="detectionFailed" class="face-error" role="alert">{{ copy.errors[detectionFailed] }}</p>
          <div class="face-actions">
            <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="Boolean(stage) || exporting" @click="detectAgain">{{ copy.detectAgain }}</button>
            <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!areas.length || selectedCount === areas.length" @click="selectAll(true)">{{ copy.selectAll }}</button>
            <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!selectedCount" @click="selectAll(false)">{{ copy.deselectAll }}</button>
          </div>
          <p>{{ copy.review }}</p>
        </div>

        <fieldset class="face-settings-section">
          <legend>{{ copy.style }}</legend>
          <div class="face-actions face-styles">
            <label v-for="mode in styles" :key="mode" class="tool-page-button tool-page-button-quiet" :class="{ 'face-current': style === mode }">
              <input v-model="style" type="radio" name="face-effect" :value="mode">{{ copy.styles[mode] }}
            </label>
          </div>
          <label v-if="style !== 'solid'" class="face-setting">
            <span>{{ style === 'blur' ? copy.strength : copy.blockSize }} <output>{{ strength }}%</output></span>
            <input v-model.number="strength" type="range" min="1" max="100">
          </label>
        </fieldset>

        <div class="face-settings-section">
          <h2>{{ copy.manual }}</h2>
          <div class="face-actions">
            <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="manualCount >= MAX_AREAS" :aria-pressed="drawing" @click="startDrawing">{{ drawing ? t('common.cancel') : copy.add }}</button>
          </div>
          <p v-if="manualCount >= MAX_AREAS">{{ copy.areaLimit }}</p>
          <ul v-if="areas.length" class="face-areas" :aria-label="copy.areas">
            <li v-for="(area, index) in areas" :key="area.id" :class="{ 'face-current': active === area.id }">
              <label>
                <input type="checkbox" :checked="area.selected" @focus="active = area.id" @change="toggleArea(area.id)">
                {{ areaLabel(area, index) }}
              </label>
              <button v-if="area.kind === 'manual'" type="button" class="tool-page-button tool-page-button-quiet" :aria-label="t('pages.faceBlur.deleteArea', { count: index + 1 })" @click="removeArea(area.id)">
                <UIcon name="i-lucide-trash-2" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </div>

        <div class="face-settings-section">
          <label class="face-setting">
            {{ copy.format }}
            <select v-model="format">
              <option value="original">{{ copy.original }}</option>
              <option v-for="(name, type) in formats" :key="type" :value="type">{{ name }}</option>
            </select>
          </label>
          <label v-if="outputType !== 'image/png'" class="face-setting">
            <span>{{ copy.quality }} <output>{{ quality }}%</output></span>
            <input v-model.number="quality" type="range" min="40" max="100">
          </label>
          <button type="button" class="tool-page-button tool-page-button-primary face-download" :disabled="exporting || Boolean(stage) || drawing || previewFailed || !selectedCount" @click="download">
            <UIcon name="i-lucide-download" aria-hidden="true" /> {{ copy.download }}
          </button>
          <p v-if="exporting" role="status">{{ copy.exporting }}</p>
          <p v-else-if="exportChanged" role="status">{{ t('common.exportAgain') }}</p>
          <p v-if="error" class="face-error" role="alert">{{ copy.errors[error] }}</p>
          <p v-else-if="!selectedCount && !stage">{{ copy.chooseArea }}</p>
        </div>
      </section>
    </div>

    <ToolStory :story="tool.story" />
    <ToolsFacts id="face-blur" :omit="['how']" />
    <div class="face-guide">
      <section>
        <h2>{{ guide.howTitle }}</h2>
        <ol><li v-for="step in guide.steps" :key="step">{{ step }}</li></ol>
      </section>
      <section><h2>{{ guide.methodTitle }}</h2><p>{{ guide.methodBody }}</p></section>
      <section><h2>{{ guide.stylesTitle }}</h2><p>{{ guide.stylesBody }}</p></section>
      <section>
        <h2>{{ guide.faqTitle }}</h2>
        <dl><div v-for="item in guide.faq" :key="item.question"><dt>{{ item.question }}</dt><dd>{{ item.answer }}</dd></div></dl>
      </section>
    </div>
    <ToolsGuide id="face-blur" :related-title="guide.related" />
  </TransformToolPage>
</template>

<style scoped>
.face-entry { width: 100%; max-width: 960px; margin-inline: auto; }
.face-workspace { display: grid; grid-template-columns: minmax(0, 1fr) minmax(270px, .53fr); gap: 20px; align-items: start; }
.face-preview, .face-inspector, .face-settings-section { min-width: 0; display: grid; gap: 10px; overflow-wrap: anywhere; }
.face-inspector { padding: 14px; border: 1px solid var(--color-outline-variant); border-radius: 16px; background: var(--color-surface-container-lowest); }
.face-settings-section { margin: 0; border: 0; padding: 0 0 14px; }
.face-settings-section + .face-settings-section { padding-top: 12px; border-top: 1px solid var(--color-outline-variant); }
.face-settings-section:last-child { padding-bottom: 0; }
.face-settings-section legend { padding: 0; margin-bottom: 8px; }
.face-toolbar, .face-file, .face-actions { display: flex; min-width: 0; flex-wrap: wrap; align-items: center; gap: 6px; }
.face-toolbar, .face-file { justify-content: space-between; }
.face-file strong { font-size: 13px; font-weight: 600; }
.face-file > div:first-child { min-width: 0; }
.face-actions .tool-page-button { padding-inline: 10px; }
.face-actions [aria-pressed='true'], .face-current { background: var(--color-surface-container-high); }
.face-styles label { cursor: pointer; }
.face-styles input, .face-setting input, .face-areas input { accent-color: var(--color-primary); }
.face-setting { display: grid; gap: 5px; min-width: 0; font-size: 13px; font-weight: 500; }
.face-setting span { display: flex; justify-content: space-between; gap: 4px; }
.face-setting select { min-width: 0; min-height: 44px; padding-inline: 8px; border: 1px solid var(--color-outline-variant); border-radius: 8px; background: var(--color-surface-container-low); }
.face-setting input[type='range'] { display: block; width: 100%; min-height: 28px; margin: 0; }
.face-areas { display: grid; gap: 2px; max-height: 230px; overflow: auto; margin: 0; padding: 0; list-style: none; }
.face-areas li { display: flex; min-width: 0; align-items: stretch; border-radius: 7px; }
.face-areas label { display: flex; align-items: center; flex: 1; gap: 7px; min-height: 44px; padding-inline: 8px; font-size: 13px; }
.face-areas .tool-page-button { flex: 0 0 44px; padding: 0; }
.face-download { width: 100%; }
.face-privacy { display: flex; align-items: center; gap: 6px; }
.face-notice { padding-block: 8px; }
.face-error { color: var(--color-error) !important; }
.face-workspace h2, legend, .face-guide h2 { margin: 0; color: var(--color-on-surface); font-size: 16px; font-weight: 600; }
.face-guide { display: grid; gap: 24px; margin: 28px 0 0; overflow-wrap: anywhere; }
.face-guide h2 { margin-bottom: 6px; }
.face-guide ol, .face-guide dd { color: var(--color-secondary); font-size: 13px; line-height: 1.6; }
.face-guide ol { padding-inline-start: 20px; }
.face-guide ol { list-style: decimal; }
.face-guide dl { display: grid; gap: 12px; }
.face-guide dt { margin-bottom: 2px; font-size: 13px; font-weight: 600; }
@media (max-width: 767px) {
  .face-workspace { grid-template-columns: minmax(0, 1fr); }
  .face-file > div:first-child { flex-basis: 100%; }
}
</style>
