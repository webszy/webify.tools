<script setup lang="ts">
import PdfImageToolPage from '~/components/tools/PdfImageToolPage.vue'
import { formatImageBytes } from '~/processing/image-compression/image'
import { PDF_DPI, type PdfResolution } from '~/processing/pdf-image/geometry'
import { convertPdfPages, createPdfThumbnails, type RasterFormat } from '~/processing/pdf-image/pdf-to-image'
import { conversionError, PDF_BYTES } from '~/processing/pdf-image/shared'

const { t, tp, messages, htmlLang } = useI18n()
const copy = computed(() => messages.value.pages.pdfImage)
const pdfCopy = computed(() => copy.value.pdf)
const file = shallowRef<File | null>(null)
const thumbnails = shallowRef<{ number: number, url: string }[]>([])
const pageCount = ref(0)
const group = ref(0)
const groupSize = 12
const scope = ref<'all' | 'selected'>('all')
const selected = ref<number[]>([])
const format = ref<RasterFormat>('png')
const resolution = ref<PdfResolution>('standard')
const quality = ref(90)
const inspecting = ref(false)
const inspectError = ref<ReturnType<typeof conversionError> | ''>('')
const picker = useTemplateRef<HTMLElement>('picker')
let inspection: AbortController | undefined

const { result, progress, busy, cancelled, exportError, clearOutput, runOutput, cancelOutput } = usePdfImageOutput()
const visiblePages = computed(() => thumbnails.value.slice(group.value * groupSize, (group.value + 1) * groupSize))
const pageFormat = computed(() => new Intl.NumberFormat(htmlLang.value))
const chosen = computed(() => scope.value === 'all' ? pageCount.value : selected.value.length)

function releaseThumbnails() {
  for (const thumbnail of thumbnails.value) URL.revokeObjectURL(thumbnail.url)
  thumbnails.value = []
  pageCount.value = 0
  group.value = 0
}

async function reset() {
  inspection?.abort()
  inspection = undefined
  inspecting.value = false
  file.value = null
  inspectError.value = ''
  releaseThumbnails()
  clearOutput()
  scope.value = 'all'
  selected.value = []
  format.value = 'png'
  resolution.value = 'standard'
  quality.value = 90
  await nextTick()
  picker.value?.querySelector('button')?.focus()
}

async function selectPdf(files: File[]) {
  const incoming = files[0]
  if (!incoming || inspection) return
  const current = new AbortController()
  inspection = current
  inspecting.value = true
  inspectError.value = ''
  file.value = incoming
  try {
    await createPdfThumbnails(incoming, current.signal, (number, total, blob) => {
      pageCount.value = total
      thumbnails.value = [...thumbnails.value, { number, url: URL.createObjectURL(blob) }]
    })
  }
  catch (cause) {
    if (!current.signal.aborted) {
      releaseThumbnails()
      file.value = null
      inspectError.value = conversionError(cause)
    }
  }
  finally {
    if (inspection === current) {
      inspection = undefined
      inspecting.value = false
    }
  }
}

function run() {
  const current = file.value
  if (!current || inspecting.value || !chosen.value) return
  const pages = scope.value === 'all' ? thumbnails.value.map(page => page.number) : [...selected.value]
  const options = { pages, format: format.value, resolution: resolution.value, quality: quality.value }
  return runOutput((signal, report) => convertPdfPages(current, options, signal, report))
}

watch([scope, selected, format, resolution, quality], clearOutput, { deep: true, flush: 'sync' })
onBeforeUnmount(() => { inspection?.abort(); releaseThumbnails() })
</script>

<template>
  <PdfImageToolPage id="pdf-to-image">
    <div v-if="!file" ref="picker">
      <FilePicker
        accept="application/pdf,.pdf" :max-file-size="PDF_BYTES" :primary-text="pdfCopy.drop"
        :detail-text="pdfCopy.inputLimit" @select="selectPdf" @invalid="inspectError = ''"
      />
    </div>
    <p v-if="inspectError" class="converter-alert" role="alert">{{ copy.errors[inspectError] }}</p>

    <div v-if="file" class="converter-panel">
      <div class="converter-actions justify-between">
        <div>
          <h2 class="converter-heading">{{ file.name }}</h2>
          <p v-if="pageCount">{{ tp('common.pageCount', pageCount) }} · {{ formatImageBytes(file.size) }}</p>
        </div>
        <button v-if="!busy" type="button" class="tool-page-button tool-page-button-quiet" @click="reset">
          {{ inspecting ? t('common.cancel') : pdfCopy.reset }}
        </button>
      </div>

      <div v-if="inspecting" class="converter-progress" role="status">
        <span>{{ pageCount ? t('pages.pdfImage.pdf.previews', { done: thumbnails.length, total: pageCount }) : t('common.readingPdf') }}</span>
        <progress :value="pageCount ? thumbnails.length : undefined" :max="pageCount || 1" :aria-label="pdfCopy.pages" />
      </div>

      <template v-else>
        <div class="converter-controls">
          <label>{{ pdfCopy.pages }}
            <select v-model="scope" :disabled="busy">
              <option value="all">{{ pdfCopy.all }}</option>
              <option value="selected">{{ pdfCopy.selected }}</option>
            </select>
          </label>
          <label>{{ copy.format }}
            <select v-model="format" :disabled="busy">
              <option value="png">PNG</option>
              <option value="jpg">JPG</option>
            </select>
          </label>
          <label>{{ pdfCopy.resolution }}
            <select v-model="resolution" :disabled="busy">
              <option v-for="(dpi, preset) in PDF_DPI" :key="preset" :value="preset">{{ pdfCopy.presets[preset] }} · {{ dpi }} DPI</option>
            </select>
          </label>
          <label v-if="format === 'jpg'">{{ pdfCopy.quality }} · {{ pageFormat.format(quality) }}%
            <input v-model.number="quality" :disabled="busy" type="range" min="1" max="100">
          </label>
        </div>

        <ul class="converter-pages">
          <li v-for="page in visiblePages" :key="page.number">
            <label :class="{ 'chosen-page': scope === 'all' || selected.includes(page.number) }">
              <div class="page-thumbnail"><ImageLoader :src="page.url" alt="" loading="lazy" fit="contain" /></div>
              <span>
                <input v-if="scope === 'selected'" v-model="selected" type="checkbox" :value="page.number" :disabled="busy">
                {{ t('pages.pdfImage.pdf.page', { page: pageFormat.format(page.number) }) }}
              </span>
            </label>
          </li>
        </ul>
        <div v-if="pageCount > groupSize" class="converter-actions">
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="group === 0" @click="group--">{{ copy.previous }}</button>
          <span class="text-sm">{{ pageFormat.format(group * groupSize + 1) }}–{{ pageFormat.format(Math.min((group + 1) * groupSize, pageCount)) }} / {{ pageFormat.format(pageCount) }}</span>
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="(group + 1) * groupSize >= pageCount" @click="group++">{{ copy.next }}</button>
        </div>

        <div class="converter-actions">
          <button type="button" class="tool-page-button tool-page-button-primary" :disabled="busy || !chosen" @click="run">{{ pdfCopy.convert }}</button>
          <button v-if="busy" type="button" class="tool-page-button tool-page-button-quiet" :disabled="cancelled" @click="cancelOutput">{{ t('common.cancel') }}</button>
          <span class="text-sm">{{ t('pages.pdfImage.pdf.chosen', { count: pageFormat.format(chosen) }) }}</span>
        </div>

        <div v-if="busy && !cancelled" class="converter-progress" role="status">
          <span>{{ progress.done === chosen ? pdfCopy.packaging : t('pages.pdfImage.converting', { done: progress.done, total: chosen }) }}</span>
          <progress :value="progress.done === chosen ? undefined : progress.done" :max="chosen || 1" :aria-label="pdfCopy.convert" />
        </div>
        <p v-if="cancelled" role="status">{{ copy.cancelled }}</p>
        <p v-if="exportError" class="converter-alert" role="alert">{{ copy.errors[exportError] }}</p>
        <template v-if="result">
          <p v-if="result.reduced" role="status">{{ t('pages.pdfImage.pdf.reduced', { count: pageFormat.format(result.reduced) }) }}</p>
          <div class="converter-output">
            <div><strong>{{ result.name }}</strong><p>{{ formatImageBytes(result.bytes) }}</p></div>
            <a class="tool-page-button tool-page-button-primary" :href="result.url" :download="result.name">
              <UIcon name="i-lucide-download" aria-hidden="true" />{{ result.name.endsWith('.zip') ? pdfCopy.downloadZip : t('common.download') }}
            </a>
          </div>
        </template>
      </template>
    </div>
  </PdfImageToolPage>
</template>

<style scoped>
.converter-pages { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 114px), 1fr)); gap: 10px; list-style: none; padding: 0; margin: 0; }
.converter-pages label { display: grid; gap: 6px; min-width: 0; padding: 6px; border: 1px solid var(--color-outline-variant); border-radius: 10px; text-align: center; }
.converter-pages label:has(input:not(:disabled)) { cursor: pointer; }
.converter-pages .chosen-page { border-color: var(--color-primary-container); }
.converter-pages label span { display: flex; min-height: 34px; align-items: center; justify-content: center; gap: 5px; font-size: 13px; }
.converter-pages input { width: 17px; height: 17px; accent-color: var(--color-primary-container); }
.page-thumbnail { height: 106px; padding: 5px; background: var(--color-surface-container-low); border-radius: 6px; }
.page-thumbnail :deep(.image-loader) { height: 100%; }
</style>
