<script setup lang="ts">
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import { readableFields } from '~/agent/tools/exif-viewer'
import type { PreviewImage } from '~/components/image/types'
import { formatImageBytes } from '~/processing/image-compression/image'
import { normalizeMetadata } from '~/processing/exif-viewer/presentation'
import { readImageMetadata } from '~/processing/exif-viewer/reader'

definePageMeta({ layout: 'default' })
const { t, tp, localePath } = useI18n()
const tool = useLocalizedTool('exif-viewer')
const category = useCategoryCopy('metadata-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
const { mode, isAgentMode } = useAgentMode()
if (!isAgentMode.value) useBreadcrumbStructuredData(() => [
  { name: t('common.home'), path: localePath('/') },
  { name: category.value.name, path: localePath('/metadata-tools') },
  { name: tool.value.name, path: localePath('/metadata-tools/exif-viewer') },
])
const userMessage = useUserMessage()

const file = shallowRef<File | null>(null)
const inspection = shallowRef<Awaited<ReturnType<typeof readImageMetadata>> | null>(null)
const previewUrl = ref('')
const previewOpen = ref(false)
const reading = ref(false)
const showReading = ref(false)
const error = ref('')
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
let controller: AbortController | undefined
const revision = ref(0)
const executionId = ref(0)
const executionRevision = ref<number>()
const inputError = ref<AgentErrorCode>()
const mounted = ref(false)
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (error.value || inspection.value?.metadataError) return 'error'
  if (reading.value) return 'reading'
  return inspection.value ? 'completed' : 'idle'
})
const outcome = computed(() => agentState.value === 'completed'
  ? (view.value?.hasMetadata ? 'metadata' : 'no_metadata')
  : undefined)
let readingTimer: ReturnType<typeof setTimeout> | undefined

const formatLabel = computed(() => inspection.value ? ({ 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' })[inspection.value.mimeType] : '')
const view = computed(() => file.value && inspection.value ? normalizeMetadata(inspection.value.raw, {
  name: file.value.name,
  type: formatLabel.value,
  size: file.value.size,
  width: inspection.value.width,
  height: inspection.value.height,
}) : null)
const fieldCount = computed(() => view.value?.allFields.length ?? 0)
const EXIF_FIELD_KEYS = new Set([
  'FileName', 'FileType', 'FileSize', 'Dimensions', 'ImageWidth', 'ImageHeight',
  'Orientation', 'ColorSpace', 'BitDepth', 'BitsPerSample', 'ColorType', 'Resolution',
  'Make', 'Model', 'LensMake', 'LensModel', 'Software', 'DateTimeOriginal', 'CreateDate',
  'ModifyDate', 'ExposureTime', 'FNumber', 'ISO', 'FocalLength', 'ExposureCompensation',
  'Flash', 'MeteringMode', 'WhiteBalance', 'latitude', 'longitude', 'GPSAltitude',
  'GPSImgDirection', 'Artist', 'Copyright', 'ImageDescription', 'UserComment',
])

function exifFieldLabel(key: string, fallback: string) {
  return EXIF_FIELD_KEYS.has(key) ? t(`exif.fields.${key}`) : fallback
}

function agentField(key: string) {
  // Display rows may use a different tag or calculate an aperture from APEX.
  // Only expose a requested tag when the parser actually returned that key.
  const raw = inspection.value?.raw
  if (outcome.value !== 'metadata' || !raw || !Object.hasOwn(raw, key) || raw[key] == null) return
  return readableFields.find(name => name === key)
}

function exifFieldValue(field: { key: string, value: string }) {
  if (field.key !== 'GPSImgDirection') return field.value
  return field.value.replace(' (true north)', t('exif.trueNorth')).replace(' (magnetic north)', t('exif.magneticNorth'))
}

const previewItems = computed<PreviewImage[]>(() => previewUrl.value && file.value ? [{
  id: previewUrl.value,
  src: previewUrl.value,
  alt: t('exif.previewOf', { name: file.value.name }),
  label: file.value.name,
  meta: inspection.value ? `${formatLabel.value} · ${inspection.value.width} × ${inspection.value.height} · ${formatImageBytes(file.value.size)}` : undefined,
}] : [])

// The page owns this preview URL and revokes it on replace, reset, and unmount.
watch(file, (original, _previous, onCleanup) => {
  if (!original) return
  const url = URL.createObjectURL(original)
  previewUrl.value = url
  onCleanup(() => {
    previewOpen.value = false
    previewUrl.value = ''
    URL.revokeObjectURL(url)
  })
}, { flush: 'sync' })

function reset() {
  inputError.value = undefined
  revision.value += 1
  executionRevision.value = undefined
  controller?.abort()
  controller = undefined
  clearTimeout(readingTimer)
  previewOpen.value = false
  file.value = null
  inspection.value = null
  reading.value = false
  showReading.value = false
  error.value = ''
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
  const token = revision.value
  executionRevision.value = token
  executionId.value++
  const current = new AbortController()
  controller = current
  error.value = ''
  file.value = selected
  reading.value = true
  readingTimer = setTimeout(() => { if (token === revision.value) showReading.value = true }, 200)
  try {
    const info = await readImageMetadata(selected, current.signal)
    // A replaced image's late parse must not overwrite the current selection.
    if (token !== revision.value || current.signal.aborted) return
    inspection.value = info
  }
  catch {
    if (token !== revision.value || current.signal.aborted) return
    inputError.value = 'input_read_failed'
    error.value = 'Unable to read this image.'
    file.value = null
    inspection.value = null
  }
  finally {
    if (token === revision.value) {
      clearTimeout(readingTimer)
      showReading.value = false
      reading.value = false
      controller = undefined
    }
  }
}

function invalidSelection(selection: { code: 'type' | 'size' | 'count' }) {
  reset()
  inputError.value = selection.code === 'type' ? 'unsupported_format' : 'invalid_input'
  error.value = selection.code === 'count' ? 'Choose one image at a time.' : 'Unsupported image format. Choose a JPEG, PNG, or WebP.'
}

function openPreview(event: MouseEvent) {
  if (!previewUrl.value) return
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
  previewOpen.value = true
}

onMounted(() => { mounted.value = true })
useAgentDocument(() => {
  mounted.value = false
  reset()
})
onBeforeUnmount(reset)
</script>

<template>
  <div
    class="exif-tool"
    data-agent-tool="exif-viewer"
    :data-agent-version="agentContractVersion"
    :data-agent-mode="mode"
    :data-agent-state="agentState"
    :data-agent-input-revision="revision"
    :data-agent-execution-id="executionId"
    :data-agent-execution-revision="executionRevision"
    :data-agent-input-type="inspection?.mimeType"
    :data-agent-outcome="outcome"
    :data-agent-error="inspection?.metadataError ? 'processing_failed' : inputError"
  >
    <nav v-if="!isAgentMode" :aria-label="t('common.breadcrumb')" class="exif-breadcrumb">
      <NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <NuxtLink :to="localePath('/metadata-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>
    <header class="exif-heading">
      <ToolsPageTitle><h1>{{ tool.name }}</h1></ToolsPageTitle>
      <AgentModeBar v-if="isAgentMode" />
      <p v-else>{{ tool.description }}</p>
    </header>

    <div v-if="!file" ref="pickerArea" class="exif-entry">
      <FilePicker
        :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
        accept="image/jpeg,image/png,image/webp"
        :primary-text="t('exif.drop')"
        :multiple="false"
        :local-only="true"
        @select="selectImage"
        @invalid="invalidSelection"
      />
      <p v-if="error" class="exif-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error) }}</p>
    </div>

    <div v-else class="exif-workspace" :aria-busy="reading" role="region" :aria-label="t('exif.inspection')">
      <section class="exif-preview-column" :aria-label="t('exif.originalImage')">
        <div class="exif-surface">
          <button v-if="previewUrl" type="button" class="exif-zoom" :aria-label="t('exif.previewNamed', { name: file.name })" @click="openPreview">
            <ImageLoader :src="previewUrl" :alt="t('exif.previewOf', { name: file.name })" fit="contain" />
          </button>
        </div>
        <div class="exif-file-row">
          <h2 class="exif-filename" :title="file.name">{{ file.name }}</h2>
          <button type="button" data-agent-id="replace" class="exif-replace" @click="replaceImage">
            <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('common.replaceImage') }}
          </button>
        </div>
        <p v-if="inspection" class="exif-file-meta">{{ formatLabel }} <span aria-hidden="true">·</span> {{ inspection.width }} × {{ inspection.height }} <span aria-hidden="true">·</span> {{ formatImageBytes(file.size) }}</p>
        <p v-else-if="showReading" class="exif-status" role="status">{{ t('common.readingMetadata') }}</p>
      </section>

      <aside
        v-if="view"
        class="exif-inspector"
        :aria-label="t('exif.imageMetadata')"
        :data-agent-id="outcome ? 'result' : undefined"
        :data-agent-input-revision="outcome ? revision : undefined"
        :data-agent-execution-id="outcome ? executionId : undefined"
        :data-agent-outcome="outcome"
      >
        <div class="exif-inspector-header">
          <h2>{{ t('exif.imageMetadata') }}</h2>
          <p v-if="fieldCount">{{ tp('common.fieldCount', fieldCount) }}</p>
        </div>
        <p v-if="inspection?.metadataError" class="exif-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(inspection.metadataError) }}</p>
        <p v-if="view.hasLocation" class="exif-note">
          {{ t('exif.locationNote') }}
          <NuxtLink :to="localePath('/privacy-tools/remove-metadata')">{{ t('exif.removeLink') }}</NuxtLink>
        </p>
        <section v-for="section in view.sections" :key="section.id" class="exif-section">
          <h3>{{ t('exif.groups.' + section.id) }}</h3>
          <dl class="exif-fields">
            <div v-for="field in section.fields" :key="section.id + '-' + field.key" class="exif-field">
              <dt>{{ exifFieldLabel(field.key, field.label) }}</dt>
              <dd :data-agent-field="agentField(field.key)">{{ exifFieldValue(field) }}</dd>
            </div>
          </dl>
        </section>
        <div v-if="!inspection?.metadataError && !view.hasMetadata" class="exif-empty">
          <p>{{ t('exif.emptyTitle') }}</p>
          <p>{{ t('exif.emptyBody') }}</p>
        </div>
        <details v-if="view.allFields.length" class="exif-all">
          <summary>{{ t('exif.allMetadata') }} <span>· {{ tp('common.fieldCount', fieldCount) }}</span></summary>
          <dl class="exif-fields">
            <div v-for="field in view.allFields" :key="field.key" class="exif-field">
              <dt>{{ field.key }}</dt>
              <dd>{{ field.value }}</dd>
            </div>
          </dl>
        </details>
      </aside>
      <aside v-else-if="showReading" class="exif-inspector" :aria-label="t('exif.imageMetadata')">
        <p class="exif-status" role="status">{{ t('common.readingMetadata') }}</p>
      </aside>
    </div>

    <ImagePreviewer v-model:open="previewOpen" :items="previewItems" />
    <ToolsFacts v-if="!isAgentMode" id="exif-viewer" />
    <ToolsGuide v-if="!isAgentMode" id="exif-viewer" />
  </div>
</template>

<style scoped>
.exif-tool { width: 100%; }
.exif-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.exif-breadcrumb a { transition: color 180ms ease; }
.exif-breadcrumb a:hover { color: var(--color-primary); }
.exif-breadcrumb > .iconify { width: 13px; height: 13px; }
.exif-heading { margin-bottom: 28px; }
.exif-tool .exif-heading h1 { margin: 0 0 12px; color: var(--color-on-surface); font-size: 42px; line-height: 1.12; font-weight: 700; letter-spacing: -.035em; }
.exif-tool .exif-heading p { margin: 0; color: var(--color-secondary); font-size: 15px; line-height: 1.6; }
.exif-entry { max-width: 960px; margin-inline: auto; }
.exif-workspace { display: grid; grid-template-columns: minmax(0, 42%) minmax(0, 1fr); gap: 28px; align-items: start; }
.exif-preview-column, .exif-inspector { min-width: 0; }
.exif-surface { height: clamp(220px, calc(100svh - 480px), 400px); overflow: hidden; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 50%, transparent); border-radius: 20px; background: #f7f8fa; box-shadow: inset 0 1px 0 rgb(255 255 255 / 85%), 0 2px 12px rgb(15 23 42 / 2%); }
.exif-surface:focus-within { overflow: visible; }
.exif-zoom { display: block; width: 100%; height: 100%; padding: 18px; border: 0; background: transparent; cursor: zoom-in; }
.exif-zoom :deep(.image-loader) { --color-background: #f7f8fa; height: 100%; }
.exif-zoom:focus-visible { outline-offset: -5px; border-radius: inherit; }
.exif-file-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; min-height: 36px; margin-top: 12px; }
.exif-filename { flex: 1 1 0%; min-width: 0; margin: 0; overflow: hidden; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.exif-replace { display: inline-flex; align-items: center; gap: 7px; flex: 0 0 auto; min-height: 36px; margin-right: -8px; padding: 6px 8px; border: 0; border-radius: 10px; background: transparent; color: var(--color-secondary); font-size: 12px; font-weight: 500; line-height: 20px; }
.exif-replace > .iconify { width: 16px; height: 16px; }
.exif-replace:hover { color: var(--color-on-surface); background: var(--color-surface-container-low); }
.exif-tool .exif-file-meta, .exif-tool .exif-status { margin: 2px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 20px; overflow-wrap: anywhere; }
.exif-file-meta { font-variant-numeric: tabular-nums; }
.exif-file-meta > span { margin-inline: 3px; }
.exif-inspector { padding: 22px 22px 18px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 50%, transparent); border-radius: 20px; background: #fff; box-shadow: 0 1px 5px rgb(15 23 42 / 3%); }
.exif-inspector-header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.exif-inspector-header h2 { margin: 0; color: var(--color-on-surface); font-size: 16px; font-weight: 600; line-height: 24px; letter-spacing: -.01em; }
.exif-tool .exif-inspector-header p { margin: 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.exif-note { margin: 14px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.exif-note a { margin-left: 6px; color: var(--color-primary); }
.exif-section { margin-top: 18px; padding-top: 14px; border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 35%, transparent); }
.exif-section h3 { margin: 0 0 10px; color: var(--color-secondary); font-size: 11px; font-weight: 600; line-height: 16px; letter-spacing: .04em; text-transform: uppercase; }
.exif-fields { display: grid; gap: 8px; margin: 0; }
.exif-field { display: grid; grid-template-columns: minmax(96px, 38%) minmax(0, 1fr); gap: 8px 16px; align-items: baseline; }
.exif-field dt { min-width: 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.exif-field dd { min-width: 0; margin: 0; color: var(--color-on-surface); font-size: 13px; line-height: 20px; text-align: right; overflow-wrap: anywhere; }
.exif-empty { margin-top: 18px; }
.exif-tool .exif-empty p { margin: 0; color: var(--color-on-surface); font-size: 14px; line-height: 22px; }
.exif-tool .exif-empty p + p { margin-top: 4px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.exif-all { margin-top: 18px; padding-top: 14px; border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 35%, transparent); }
.exif-all summary { color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; cursor: pointer; }
.exif-all summary span { color: var(--color-secondary); font-weight: 400; }
.exif-all .exif-fields { margin-top: 12px; }
.exif-tool .exif-error { display: flex; align-items: center; gap: 7px; margin: 14px 0 0; color: var(--color-error); font-size: 13px; line-height: 20px; }
.exif-entry .exif-error { justify-content: center; }
.exif-error .iconify { flex-shrink: 0; width: 16px; height: 16px; }
@media (min-width: 768px) and (max-width: 959px) {
  .exif-workspace { gap: 20px; }
  .exif-surface { height: clamp(220px, calc(100svh - 480px), 360px); }
}
@media (max-width: 767px) {
  .exif-workspace { grid-template-columns: minmax(0, 1fr); gap: 20px; }
  .exif-surface { height: clamp(240px, 78vw, 360px); border-radius: 18px; }
  .exif-inspector { border-radius: 18px; }
}
@media (max-width: 639px) {
  .exif-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .exif-tool .exif-heading h1 { font-size: 34px; line-height: 1.15; }
  .exif-tool .exif-heading p { font-size: 14px; }
  .exif-zoom { padding: 14px; }
  .exif-file-row { gap: 8px; }
  .exif-replace { min-height: 44px; }
  .exif-inspector { padding: 16px; }
  .exif-field { grid-template-columns: minmax(0, 1fr); gap: 2px; }
  .exif-field dd { text-align: left; }
}
@media (prefers-reduced-motion: reduce) {
  .exif-breadcrumb a, .exif-replace { transition: none; }
}
</style>
