<script setup lang="ts">
import ToolStory from '~/components/tools/ToolStory.vue'
import { formatImageBytes } from '~/processing/image-compression/image'
import {
  PNG_MAX_BYTES,
  PngError,
  assertPngBudget,
  compositeToRgb,
  encodeRgbPng,
  inspectPng,
  measureSourceAlpha,
  opaquePngFilename,
  validateRgbPng,
} from '~/processing/png'
import type { PngErrorCode, PngInfo } from '~/processing/png'

definePageMeta({ layout: 'default' })

const { t, localePath } = useI18n()
const route = useRoute()
const tool = useLocalizedTool('app-icon-alpha-remover')
const category = useCategoryCopy('image-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
useBreadcrumbStructuredData(() => [
  { name: category.value.name, path: localePath('/image-tools') },
  { name: tool.value.name, path: route.path },
])

type BackgroundChoice = 'white' | 'black' | 'custom'
type AlphaStatus = 'notChecked' | 'detected' | 'transparency' | 'absent' | 'failed'
type BusyPhase = '' | 'loading' | 'inspecting' | 'processing' | 'validating'

const ERROR_KEY = {
  'invalid-signature': 'pages.alpha.invalidPng',
  'missing-ihdr': 'pages.alpha.invalidPng',
  'truncated': 'pages.alpha.invalidPng',
  'bad-chunk-length': 'pages.alpha.invalidPng',
  'bad-crc': 'pages.alpha.invalidPng',
  'bad-dimensions': 'pages.alpha.invalidPng',
  'unsupported': 'pages.alpha.invalidPng',
  'trailing': 'pages.alpha.invalidPng',
  'animated': 'pages.alpha.animated',
  'too-large': 'pages.alpha.tooLarge',
  'decode-failed': 'pages.alpha.unreadable',
  'invalid-color': 'pages.alpha.hexInvalid',
  'composite-failed': 'pages.alpha.compositeFailed',
  'browser-only': 'pages.alpha.unreadable',
  'invalid-rgb': 'pages.alpha.encodeFailed',
  'encode-failed': 'pages.alpha.encodeFailed',
  'validation-failed': 'pages.alpha.validationFailed',
} satisfies Record<PngErrorCode, string>

const file = shallowRef<File | null>(null)
const previewUrl = ref('')
const resultUrl = ref('')
const width = ref(0)
const height = ref(0)
const error = ref('')
const backgroundChoice = ref<BackgroundChoice>('white')
const hexDraft = ref('#FFFFFF')
const customColor = ref('#FFFFFF')
const hexTouched = ref(false)
const replaceInput = useTemplateRef<HTMLInputElement>('replaceInput')
const busyPhase = ref<BusyPhase>('')
const resultReady = ref(false)
const alphaStatus = ref<AlphaStatus>('notChecked')
const pngInfo = shallowRef<PngInfo | null>(null)
const transparentPixels = ref<boolean | null>(null)
const outputSize = ref(0)

let generation = 0
let encodeToken = 0
let ownedUrl = ''
let outputOwnedUrl = ''
let sourceBitmap: ImageBitmap | null = null
let outputBytes: Uint8Array | null = null
let outputColor = ''
let encodeTimer: ReturnType<typeof setTimeout> | undefined
let downloadTimer: ReturnType<typeof setTimeout> | undefined
let downloadUrl = ''
let loadController: AbortController | undefined

const backgroundColor = computed(() => {
  if (backgroundChoice.value === 'white') return '#FFFFFF'
  if (backgroundChoice.value === 'black') return '#000000'
  return customColor.value
})
const hexInvalid = computed(() => {
  if (backgroundChoice.value !== 'custom' || normalizeOpaqueHex(hexDraft.value)) return false
  return hexTouched.value || /[^#0-9a-fA-F]/.test(hexDraft.value) || hexDraft.value.trim().length > 7
})
const frameStyle = computed(() => width.value && height.value ? { '--alpha-ratio': String(width.value / height.value) } : undefined)
const phase = computed(() => {
  if (busyPhase.value === 'inspecting') return 'inspecting'
  if (busyPhase.value === 'validating') return 'validating'
  if (busyPhase.value === 'processing') return 'processing'
  if (busyPhase.value === 'loading') return 'loading'
  if (error.value && !file.value) return 'error'
  if (error.value && !resultReady.value) return 'error'
  if (resultReady.value) return 'ready'
  if (file.value) return 'workspace'
  return 'empty'
})
const downloadDisabled = computed(() => busyPhase.value !== '' || !resultReady.value || outputColor !== backgroundColor.value || !outputBytes)
const fileMeta = computed(() => file.value ? {
  name: file.value.name,
  dimensions: t('pages.alpha.dimensionsValue', { width: width.value, height: height.value }),
  size: formatImageBytes(file.value.size),
} : null)
const outputSizeLabel = computed(() => outputSize.value > 0 ? formatImageBytes(outputSize.value) : '')
const colorTypeLabel = computed(() => {
  const info = pngInfo.value
  if (!info) return ''
  const names: Record<number, string> = {
    0: t('pages.alpha.colors.gray'),
    2: t('pages.alpha.colors.rgb'),
    3: t('pages.alpha.colors.indexed'),
    4: t('pages.alpha.colors.grayAlpha'),
    6: t('pages.alpha.colors.rgba'),
  }
  return t('pages.alpha.colorTypeValue', {
    type: info.colorType,
    name: names[info.colorType] ?? t('pages.alpha.colors.unknown'),
  })
})
const alphaHintKey = computed(() => {
  if (alphaStatus.value === 'detected' && transparentPixels.value === false) return 'pages.alpha.hintDetectedSolid'
  if (alphaStatus.value === 'detected') return 'pages.alpha.hintDetected'
  if (alphaStatus.value === 'transparency') return 'pages.alpha.hintTransparency'
  if (alphaStatus.value === 'absent') return 'pages.alpha.hintAbsent'
  if (alphaStatus.value === 'failed') return 'pages.alpha.hintFailed'
  return 'pages.alpha.alphaHint'
})

function normalizeOpaqueHex(value: string) {
  const trimmed = value.trim()
  const hex = trimmed.startsWith('#') ? trimmed : `#${trimmed}`
  if (!/^#[0-9a-fA-F]{3}$/.test(hex) && !/^#[0-9a-fA-F]{6}$/.test(hex)) return
  if (hex.length === 4) {
    const [red, green, blue] = hex.slice(1)
    return `#${red}${red}${green}${green}${blue}${blue}`.toUpperCase()
  }
  return hex.toUpperCase()
}

function isAcceptedPng(selected: File) {
  return selected.type.toLowerCase() === 'image/png' || selected.name.toLowerCase().endsWith('.png')
}

function errorKey(cause: unknown) {
  if (cause instanceof PngError) return ERROR_KEY[cause.code]
  if (cause instanceof DOMException && cause.name === 'AbortError') return ''
  return 'pages.alpha.unreadable'
}

function pngBlob(bytes: Uint8Array) {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return new Blob([copy], { type: 'image/png' })
}

function clearEncodeTimer() {
  if (!encodeTimer) return
  clearTimeout(encodeTimer)
  encodeTimer = undefined
}

function releaseOutput() {
  resultReady.value = false
  outputColor = ''
  outputBytes = null
  outputSize.value = 0
  if (outputOwnedUrl) URL.revokeObjectURL(outputOwnedUrl)
  outputOwnedUrl = ''
  resultUrl.value = ''
}

async function decodeBitmap(source: Blob) {
  if (typeof createImageBitmap !== 'function') throw new PngError('decode-failed', 'The browser could not decode this PNG.')
  try {
    return await createImageBitmap(source, { premultiplyAlpha: 'none', imageOrientation: 'none' })
  }
  catch {
    try {
      return await createImageBitmap(source)
    }
    catch (cause) {
      throw new PngError('decode-failed', 'The browser could not decode this PNG.', { cause })
    }
  }
}

function scheduleEncode(delay: number) {
  clearEncodeTimer()
  const token = ++encodeToken
  const color = backgroundColor.value
  encodeTimer = setTimeout(() => {
    void runEncode(token, color)
  }, delay)
}

async function runEncode(token: number, color: string) {
  const bitmap = sourceBitmap
  if (!bitmap || token !== encodeToken) return
  busyPhase.value = 'processing'
  error.value = ''
  try {
    await nextTick()
    await new Promise(resolve => setTimeout(resolve, 0))
    if (token !== encodeToken || sourceBitmap !== bitmap) return
    const rgb = compositeToRgb(bitmap, { backgroundColor: color })
    if (token !== encodeToken || backgroundColor.value !== color) return
    busyPhase.value = 'validating'
    const encoded = encodeRgbPng(rgb)
    const validation = validateRgbPng(encoded, { width: rgb.width, height: rgb.height })
    if (!validation.valid || validation.colorType !== 2 || validation.bitDepth !== 8 || validation.hasTransparency) {
      throw new PngError('validation-failed', 'The RGB PNG did not pass validation.')
    }
    if (token !== encodeToken || backgroundColor.value !== color) return
    const url = URL.createObjectURL(pngBlob(encoded))
    const previous = outputOwnedUrl
    outputOwnedUrl = url
    outputBytes = encoded
    outputColor = color
    outputSize.value = encoded.byteLength
    resultUrl.value = url
    resultReady.value = true
    if (previous && previous !== url) URL.revokeObjectURL(previous)
  }
  catch (cause) {
    if (token !== encodeToken) return
    releaseOutput()
    error.value = errorKey(cause) || 'pages.alpha.encodeFailed'
  }
  finally {
    if (token === encodeToken && (busyPhase.value === 'processing' || busyPhase.value === 'validating')) busyPhase.value = ''
  }
}

async function readSelection(selected: File) {
  const token = ++generation
  loadController?.abort()
  const controller = new AbortController()
  loadController = controller
  busyPhase.value = 'loading'
  error.value = ''
  try {
    if (selected.size > PNG_MAX_BYTES) throw new PngError('too-large', 'This PNG is too large to process in the browser.')
    const bytes = new Uint8Array(await selected.arrayBuffer())
    if (token !== generation || controller.signal.aborted) return
    busyPhase.value = 'inspecting'
    const info = inspectPng(bytes)
    assertPngBudget(info.width, info.height, selected.size)
    if (info.isAnimated) throw new PngError('animated', 'Animated PNG is unsupported.')
    const bitmap = await decodeBitmap(pngBlob(bytes))
    if (token !== generation || controller.signal.aborted) {
      bitmap.close()
      return
    }
    if (bitmap.width !== info.width || bitmap.height !== info.height) {
      bitmap.close()
      throw new PngError('decode-failed', 'The decoded image does not match the PNG header.')
    }
    let transparent = false
    try {
      transparent = measureSourceAlpha(bitmap)
    }
    catch (cause) {
      bitmap.close()
      throw cause instanceof PngError ? cause : new PngError('decode-failed', 'Alpha detection failed.', { cause })
    }
    if (token !== generation || controller.signal.aborted) {
      bitmap.close()
      return
    }
    const url = URL.createObjectURL(selected)
    const previousUrl = ownedUrl
    const previousBitmap = sourceBitmap
    ownedUrl = url
    sourceBitmap = bitmap
    previewUrl.value = url
    width.value = info.width
    height.value = info.height
    file.value = selected
    pngInfo.value = info
    transparentPixels.value = transparent
    alphaStatus.value = info.hasAlphaChannel ? 'detected' : info.hasTransparencyChunk ? 'transparency' : 'absent'
    clearEncodeTimer()
    releaseOutput()
    if (previousUrl && previousUrl !== url) URL.revokeObjectURL(previousUrl)
    previousBitmap?.close()
    busyPhase.value = ''
    scheduleEncode(0)
  }
  catch (cause) {
    if (token !== generation) return
    const key = errorKey(cause)
    if (key) error.value = key
  }
  finally {
    if (token === generation && (busyPhase.value === 'loading' || busyPhase.value === 'inspecting')) busyPhase.value = ''
  }
}

function onSelect(files: File[]) {
  const selected = files[0]
  if (selected) void readSelection(selected)
}

function invalidSelection(payload: { code: 'type' | 'size' | 'count' }) {
  error.value = payload.code === 'size' ? 'pages.alpha.tooLarge' : 'pages.alpha.unsupported'
}

function changePng() {
  replaceInput.value?.click()
}

function onReplace(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const selected = input.files?.[0]
  input.value = ''
  if (!selected) return
  if (!isAcceptedPng(selected)) {
    error.value = 'pages.alpha.unsupported'
    return
  }
  if (selected.size > PNG_MAX_BYTES) {
    error.value = 'pages.alpha.tooLarge'
    return
  }
  void readSelection(selected)
}

function downloadPng() {
  if (downloadDisabled.value || !outputBytes || !file.value || outputColor !== backgroundColor.value) return
  try {
    const url = URL.createObjectURL(pngBlob(outputBytes))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = opaquePngFilename(file.value.name)
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    if (downloadTimer) clearTimeout(downloadTimer)
    if (downloadUrl) URL.revokeObjectURL(downloadUrl)
    downloadUrl = url
    downloadTimer = setTimeout(() => {
      if (downloadUrl === url) {
        URL.revokeObjectURL(url)
        downloadUrl = ''
      }
      downloadTimer = undefined
    }, 1500)
  }
  catch {
    error.value = 'pages.alpha.downloadFailed'
  }
}

function onHexInput(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const next = normalizeOpaqueHex(input.value)
  if (next) customColor.value = next
}

function commitHex() {
  hexTouched.value = true
  const next = normalizeOpaqueHex(hexDraft.value)
  if (next) hexDraft.value = next
}

function onColorPicker(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const next = normalizeOpaqueHex(input.value)
  if (!next) return
  hexDraft.value = next
  customColor.value = next
  hexTouched.value = false
}

watch(backgroundColor, () => {
  if (!sourceBitmap) return
  releaseOutput()
  scheduleEncode(250)
})

onBeforeUnmount(() => {
  generation += 1
  encodeToken += 1
  loadController?.abort()
  clearEncodeTimer()
  if (downloadTimer) clearTimeout(downloadTimer)
  if (downloadUrl) URL.revokeObjectURL(downloadUrl)
  downloadUrl = ''
  sourceBitmap?.close()
  sourceBitmap = null
  if (ownedUrl) URL.revokeObjectURL(ownedUrl)
  if (outputOwnedUrl) URL.revokeObjectURL(outputOwnedUrl)
  ownedUrl = ''
  outputOwnedUrl = ''
  outputBytes = null
})
</script>

<template>
  <div class="alpha-tool" :data-phase="phase">
    <nav :aria-label="t('common.breadcrumb')" class="alpha-breadcrumb">
      <NuxtLink :to="localePath('/image-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>
    <header class="alpha-heading">
      <h1>{{ tool.name }}</h1>
      <p>{{ tool.description }}</p>
    </header>

    <div v-if="!file" class="alpha-entry">
      <FilePicker
        accept=".png,image/png"
        :primary-text="t('pages.alpha.drop')"
        :secondary-text="t('pages.alpha.browse')"
        :detail-text="`${t('pages.alpha.choose')}\n${t('pages.alpha.formats')}`"
        :trust-text="t('pages.alpha.private')"
        :multiple="false"
        :local-only="true"
        :paste="true"
        :max-file-size="PNG_MAX_BYTES"
        @select="onSelect"
        @invalid="invalidSelection"
      />
      <p v-if="busyPhase === 'loading' || busyPhase === 'inspecting'" class="alpha-reading" role="status">{{ busyPhase === 'inspecting' ? t('pages.alpha.inspecting') : t('pages.alpha.reading') }}</p>
      <p v-if="error" class="alpha-error" role="alert">
        <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ t(error) }}
      </p>
    </div>

    <section v-else class="alpha-workspace" :aria-label="t('pages.alpha.workspace')" :aria-busy="busyPhase !== ''">
      <div class="alpha-compare-wrap">
      <div class="alpha-compare" :aria-label="t('pages.alpha.compare')">
        <figure class="alpha-pane">
          <figcaption>{{ t('pages.alpha.original') }}</figcaption>
          <div class="alpha-stage">
            <div class="alpha-fit">
              <div v-if="frameStyle" class="alpha-frame alpha-frame-original" :style="frameStyle">
                <ImageLoader v-if="previewUrl" :src="previewUrl" :alt="t('pages.alpha.previewOriginal', { name: file.name })" fit="contain" />
              </div>
            </div>
          </div>
          <p class="alpha-filename" translate="no" :title="file.name">{{ file.name }}</p>
        </figure>
        <figure class="alpha-pane">
          <figcaption>{{ t('pages.alpha.result') }}</figcaption>
          <div class="alpha-stage">
            <div class="alpha-fit">
              <div v-if="frameStyle" class="alpha-frame" :style="{ ...frameStyle, backgroundColor }">
                <ImageLoader v-if="resultReady && resultUrl" :src="resultUrl" :alt="t('pages.alpha.previewVerified', { name: file.name })" fit="contain" />
                <ImageLoader v-else-if="previewUrl" :src="previewUrl" :alt="t('pages.alpha.previewResult', { name: file.name })" fit="contain" />
              </div>
            </div>
          </div>
          <p class="alpha-note">{{ resultReady ? t('pages.alpha.verifiedNote') : t('pages.alpha.previewNote') }}</p>
        </figure>
      </div>
      </div>

      <aside class="alpha-panel">
        <fieldset class="alpha-section">
          <legend>{{ t('pages.alpha.background') }}</legend>
          <div class="alpha-choices" role="radiogroup" :aria-label="t('pages.alpha.background')">
            <label class="alpha-choice" :class="{ selected: backgroundChoice === 'white' }">
              <input v-model="backgroundChoice" class="sr-only" type="radio" name="alpha-background" value="white">
              <span class="alpha-choice-swatch" style="background: #ffffff" aria-hidden="true" />
              <span>{{ t('pages.alpha.white') }}</span>
            </label>
            <label class="alpha-choice" :class="{ selected: backgroundChoice === 'black' }">
              <input v-model="backgroundChoice" class="sr-only" type="radio" name="alpha-background" value="black">
              <span class="alpha-choice-swatch alpha-choice-swatch-dark" style="background: #000000" aria-hidden="true" />
              <span>{{ t('pages.alpha.black') }}</span>
            </label>
            <label class="alpha-choice" :class="{ selected: backgroundChoice === 'custom' }">
              <input v-model="backgroundChoice" class="sr-only" type="radio" name="alpha-background" value="custom">
              <span class="alpha-choice-swatch" :style="{ backgroundColor: customColor }" aria-hidden="true" />
              <span>{{ t('pages.alpha.custom') }}</span>
            </label>
          </div>
          <div v-if="backgroundChoice === 'custom'" class="alpha-custom">
            <label class="alpha-picker">
              <input type="color" :value="customColor" :aria-label="t('pages.alpha.colorPicker')" @input="onColorPicker">
            </label>
            <label class="alpha-hex">
              <span>{{ t('pages.alpha.hexLabel') }}</span>
              <input
                v-model="hexDraft"
                type="text"
                inputmode="text"
                spellcheck="false"
                autocapitalize="off"
                autocomplete="off"
                maxlength="9"
                :aria-invalid="hexInvalid || undefined"
                :aria-describedby="hexInvalid ? 'alpha-hex-error' : undefined"
                @input="onHexInput"
                @blur="commitHex"
              >
            </label>
            <span class="alpha-current" :style="{ backgroundColor: customColor }" aria-hidden="true" />
          </div>
          <p v-if="hexInvalid" id="alpha-hex-error" class="alpha-field-error" role="alert">{{ t('pages.alpha.hexInvalid') }}</p>
        </fieldset>

        <section v-if="fileMeta" class="alpha-section" aria-labelledby="alpha-file-heading">
          <h2 id="alpha-file-heading">{{ t('pages.alpha.fileInfo') }}</h2>
          <dl class="alpha-facts">
            <div>
              <dt>{{ t('pages.alpha.file') }}</dt>
              <dd translate="no" :title="fileMeta.name">{{ fileMeta.name }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.alpha.dimensions') }}</dt>
              <dd>{{ fileMeta.dimensions }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.alpha.size') }}</dt>
              <dd>{{ fileMeta.size }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.alpha.type') }}</dt>
              <dd>{{ t('pages.alpha.typePng') }}</dd>
            </div>
          </dl>
          <p v-if="width !== height" class="alpha-hint">{{ t('pages.alpha.squareHint') }}</p>
        </section>

        <section class="alpha-section" aria-labelledby="alpha-channel-heading">
          <h2 id="alpha-channel-heading">{{ t('pages.alpha.alphaTitle') }}</h2>
          <p class="alpha-state" :data-status="alphaStatus" :data-color-type="pngInfo?.colorType" :data-transparent="transparentPixels === null ? undefined : String(transparentPixels)">{{ t(`pages.alpha.alphaStatus.${alphaStatus}`) }}</p>
          <dl v-if="pngInfo" class="alpha-facts">
            <div>
              <dt>{{ t('pages.alpha.colorType') }}</dt>
              <dd>{{ colorTypeLabel }}</dd>
            </div>
            <div>
              <dt>{{ t('pages.alpha.alphaChannel') }}</dt>
              <dd>{{ pngInfo.hasAlphaChannel ? t('pages.alpha.yes') : t('pages.alpha.no') }}</dd>
            </div>
            <div v-if="transparentPixels !== null">
              <dt>{{ t('pages.alpha.transparentPixels') }}</dt>
              <dd>{{ transparentPixels ? t('pages.alpha.yes') : t('pages.alpha.no') }}</dd>
            </div>
          </dl>
          <p v-if="pngInfo && pngInfo.bitDepth !== 8" class="alpha-hint">{{ t('pages.alpha.bitDepthNote') }}</p>
          <p class="alpha-hint">{{ t(alphaHintKey) }}</p>
        </section>

        <section class="alpha-section" aria-labelledby="alpha-output-heading">
          <h2 id="alpha-output-heading">{{ t('pages.alpha.outputTitle') }}</h2>
          <p v-if="busyPhase === 'inspecting'" class="alpha-reading" role="status">{{ t('pages.alpha.inspecting') }}</p>
          <p v-else-if="busyPhase === 'processing'" class="alpha-reading" role="status">{{ t('pages.alpha.processing') }}</p>
          <p v-else-if="busyPhase === 'validating'" class="alpha-reading" role="status">{{ t('pages.alpha.validating') }}</p>
          <p v-else-if="resultReady" class="alpha-verified" role="status">
            <UIcon name="i-lucide-circle-check" aria-hidden="true" />{{ t('pages.alpha.resultReady') }}
          </p>
          <template v-if="resultReady">
            <p class="alpha-output-format">{{ t('pages.alpha.outputFormat') }}</p>
            <p class="alpha-output-body">{{ t('pages.alpha.outputBody') }}</p>
            <dl class="alpha-facts">
              <div>
                <dt>{{ t('pages.alpha.outputDimensions') }}</dt>
                <dd>{{ fileMeta?.dimensions }}</dd>
              </div>
              <div>
                <dt>{{ t('pages.alpha.outputSize') }}</dt>
                <dd>{{ outputSizeLabel }}</dd>
              </div>
            </dl>
          </template>
          <p v-else class="alpha-hint">{{ t('pages.alpha.outputNote') }}</p>
          <button type="button" class="alpha-button alpha-button-primary" :disabled="downloadDisabled" :aria-describedby="resultReady ? undefined : 'alpha-download-note'" @click="downloadPng">
            <UIcon name="i-lucide-download" aria-hidden="true" />{{ t('pages.alpha.download') }}
          </button>
          <p v-if="!resultReady" id="alpha-download-note" class="alpha-hint">{{ t('pages.alpha.downloadUnavailable') }}</p>
          <button type="button" class="alpha-button alpha-button-quiet alpha-button-line" @click="changePng">
            <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('pages.alpha.change') }}
          </button>
          <input
            ref="replaceInput"
            class="alpha-replace-input"
            type="file"
            tabindex="-1"
            aria-hidden="true"
            accept=".png,image/png"
            @change="onReplace"
          >
          <p v-if="busyPhase === 'loading'" class="alpha-reading" role="status">{{ t('pages.alpha.reading') }}</p>
          <p v-if="error" class="alpha-error" role="alert">
            <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ t(error) }}
          </p>
        </section>
      </aside>
    </section>
    <ToolStory :story="tool.story" class="alpha-story" />
    <ToolsFacts id="app-icon-alpha-remover" />
    <ToolsGuide id="app-icon-alpha-remover" />
  </div>
</template>

<style scoped>
@media (prefers-color-scheme: dark) {
  .alpha-story {
    color-scheme: dark;
    --color-surface-container-low: var(--color-inverse-surface);
    --color-on-surface: var(--color-inverse-on-surface);
    --color-on-surface-variant: var(--color-secondary-fixed);
    --color-secondary: var(--color-secondary-fixed-dim);
  }
}
.alpha-tool { width: 100%; min-width: 0; overflow-x: clip; }
.alpha-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.alpha-breadcrumb a { transition: color 180ms ease; }
.alpha-breadcrumb a:hover { color: var(--color-primary); }
.alpha-breadcrumb > .iconify { width: 13px; height: 13px; }
.alpha-heading { margin-bottom: 28px; }
.alpha-tool .alpha-heading h1 { margin: 0 0 12px; color: var(--color-on-surface); font-size: 42px; line-height: 1.12; font-weight: 700; letter-spacing: -.035em; overflow-wrap: anywhere; }
.alpha-tool .alpha-heading p { margin: 0; color: var(--color-secondary); font-size: 15px; line-height: 1.6; }
.alpha-entry { width: 100%; max-width: 960px; margin-inline: auto; }
.alpha-entry :deep(.file-picker-well) { min-height: clamp(280px, 42vw, 420px); padding: 48px 28px; }
.alpha-entry :deep(.file-picker-primary) { font-size: 22px; font-weight: 650; line-height: 1.3; letter-spacing: -.02em; }
.alpha-entry :deep(.file-picker-detail) { white-space: pre-line; }
.alpha-tool .alpha-reading { margin: 12px 0 0; color: var(--color-secondary); font-size: 13px; line-height: 20px; }
.alpha-entry .alpha-reading,
.alpha-entry .alpha-error { text-align: center; }
.alpha-tool .alpha-error { display: flex; align-items: flex-start; gap: 7px; margin: 14px 0 0; color: var(--color-error); font-size: 13px; line-height: 20px; }
.alpha-entry .alpha-error { justify-content: center; }
.alpha-error .iconify { flex-shrink: 0; width: 16px; height: 16px; margin-top: 2px; }

.alpha-workspace { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: 20px; min-width: 0; }
.alpha-compare-wrap { container-type: inline-size; min-width: 0; }
.alpha-compare { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; min-width: 0; }
.alpha-pane { min-width: 0; margin: 0; }
.alpha-tool .alpha-pane figcaption { margin: 0 0 8px; color: var(--color-on-surface); font-size: 13px; font-weight: 600; line-height: 20px; }
.alpha-stage { height: clamp(200px, 58vw, 280px); min-width: 0; padding: 16px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); border-radius: 18px; background: #f7f8fa; box-shadow: inset 0 1px 0 rgb(255 255 255 / 85%); }
.alpha-fit { display: grid; place-items: center; width: 100%; height: 100%; min-width: 0; min-height: 0; container-type: size; }
.alpha-frame { width: min(100cqw, calc(100cqh * var(--alpha-ratio))); max-width: 100%; max-height: 100%; aspect-ratio: var(--alpha-ratio); }
.alpha-frame-original {
  background-color: #f7f8fa;
  background-image:
    linear-gradient(45deg, #e7e9ef 25%, transparent 25%),
    linear-gradient(-45deg, #e7e9ef 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #e7e9ef 75%),
    linear-gradient(-45deg, transparent 75%, #e7e9ef 75%);
  background-size: 16px 16px;
  background-position: 0 0, 0 8px, 8px -8px, -8px 0;
}
.alpha-frame :deep(.image-loader) { width: 100%; height: 100%; background: transparent; --color-background: transparent; }
.alpha-frame :deep(.image-loader)::before { content: none; }
.alpha-frame :deep(.image-loader-image) { background: transparent; }
.alpha-filename { margin: 8px 0 0; overflow: hidden; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.alpha-tool .alpha-note,
.alpha-tool .alpha-hint { margin: 8px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }

.alpha-panel { position: relative; min-width: 0; padding: 16px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 18px; background: white; box-shadow: 0 1px 5px rgb(15 23 42 / 3%); }
.alpha-section { min-width: 0; min-inline-size: 0; margin: 0; padding: 0; border: 0; }
.alpha-section + .alpha-section { margin-top: 16px; padding-top: 16px; border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); }
.alpha-section legend,
.alpha-tool .alpha-panel h2 { margin: 0 0 10px; padding: 0; color: var(--color-on-surface); font-size: 13px; font-weight: 600; line-height: 20px; }
.alpha-choices { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.alpha-choice { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-width: 0; min-height: 64px; padding: 8px 4px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 65%, transparent); border-radius: 10px; background: white; color: var(--color-secondary); font-size: 12px; font-weight: 600; line-height: 16px; text-align: center; cursor: pointer; }
.alpha-choice.selected { border-color: var(--color-primary-container); background: color-mix(in srgb, var(--color-primary-fixed) 62%, white); color: var(--color-primary); }
.alpha-choice:has(input:focus-visible) { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.alpha-choice-swatch { width: 16px; height: 16px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 80%, transparent); border-radius: 4px; }
.alpha-choice-swatch-dark { border-color: rgb(15 23 42 / 35%); }
.alpha-custom { display: flex; align-items: flex-end; gap: 8px; margin-top: 12px; min-width: 0; }
.alpha-picker { flex: 0 0 auto; }
.alpha-picker input { width: 44px; height: 44px; padding: 4px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 70%, transparent); border-radius: 10px; background: white; cursor: pointer; }
.alpha-picker input::-webkit-color-swatch-wrapper { padding: 0; }
.alpha-picker input::-webkit-color-swatch { border: 0; border-radius: 6px; }
.alpha-picker input:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.alpha-hex { display: flex; flex: 1 1 auto; flex-direction: column; gap: 4px; min-width: 0; color: var(--color-secondary); font-size: 12px; line-height: 16px; }
.alpha-hex input { width: 100%; min-width: 0; min-height: 44px; padding: 8px 10px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 70%, transparent); border-radius: 10px; background: white; color: var(--color-on-surface); font: inherit; font-size: 13px; line-height: 20px; font-variant-numeric: tabular-nums; }
.alpha-hex input[aria-invalid='true'] { border-color: var(--color-error); }
.alpha-hex input:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.alpha-current { flex: 0 0 auto; width: 44px; height: 44px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 70%, transparent); border-radius: 10px; }
.alpha-tool .alpha-field-error { margin: 8px 0 0; color: var(--color-error); font-size: 12px; line-height: 18px; }
.alpha-facts { display: grid; gap: 8px; margin: 0; }
.alpha-facts div { display: grid; grid-template-columns: minmax(5.5rem, 38%) minmax(0, 1fr); gap: 12px; align-items: baseline; }
.alpha-facts dt { min-width: 0; color: var(--color-secondary); font-size: 13px; line-height: 20px; }
.alpha-facts dd { min-width: 0; margin: 0; overflow-wrap: anywhere; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 20px; font-variant-numeric: tabular-nums; }
.alpha-tool .alpha-state { margin: 0 0 8px; color: var(--color-secondary); font-size: 13px; font-weight: 600; line-height: 20px; }
.alpha-verified { display: flex; align-items: center; gap: 6px; margin: 0 0 8px; color: var(--color-primary); font-size: 13px; font-weight: 600; line-height: 20px; }
.alpha-verified .iconify { width: 16px; height: 16px; flex-shrink: 0; }
.alpha-state[data-status='failed'] { color: var(--color-error); }
.alpha-tool .alpha-output-format { margin: 0; color: var(--color-on-surface); font-size: 14px; font-weight: 650; line-height: 22px; }
.alpha-tool .alpha-output-body { margin: 4px 0 0; color: var(--color-secondary); font-size: 13px; line-height: 20px; }
.alpha-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; width: 100%; min-width: 0; min-height: 40px; margin-top: 12px; padding: 8px 12px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--color-secondary); font: inherit; font-size: 13px; font-weight: 500; line-height: 20px; white-space: normal; overflow-wrap: anywhere; text-align: center; cursor: pointer; }
.alpha-button > .iconify { width: 16px; height: 16px; flex-shrink: 0; }
.alpha-button-primary { color: white; background: var(--color-primary-container); box-shadow: 0 1px 2px rgb(79 70 229 / 10%); }
.alpha-button-primary:hover:not(:disabled) { background: var(--color-primary); }
.alpha-button-primary:disabled { color: color-mix(in srgb, var(--color-primary-container) 55%, white); background: color-mix(in srgb, var(--color-primary-container) 28%, white); box-shadow: none; cursor: default; }
.alpha-button-line { border-color: color-mix(in srgb, var(--color-outline-variant) 70%, transparent); background: white; }
.alpha-button-quiet:hover:not(:disabled) { color: var(--color-on-surface); background: var(--color-surface-container-low); }
.alpha-button:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.alpha-replace-input { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.alpha-panel .alpha-error { justify-content: flex-start; }

@container (min-width: 520px) {
  .alpha-compare { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .alpha-stage { height: clamp(240px, 32vw, 440px); }
}
@media (hover: hover) and (pointer: fine) {
  .alpha-choice:hover { color: var(--color-on-surface); }
}
@media (min-width: 960px) {
  .alpha-workspace { grid-template-columns: minmax(0, 65fr) minmax(240px, 35fr); gap: 24px; }
  .alpha-stage { border-radius: 20px; }
  .alpha-panel { padding: 20px; border-radius: 20px; }
}
@media (max-width: 639px) {
  .alpha-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .alpha-tool .alpha-heading h1 { font-size: 34px; line-height: 1.15; }
  .alpha-tool .alpha-heading p { font-size: 14px; }
  .alpha-entry :deep(.file-picker-well) { min-height: 240px; padding: 32px 16px; }
  .alpha-entry :deep(.file-picker-primary) { font-size: 18px; }
  .alpha-choice, .alpha-button, .alpha-hex input { min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  .alpha-breadcrumb a, .alpha-button { transition: none; }
}
@supports not (width: 1cqw) {
  .alpha-frame { width: 100%; height: auto; }
}
</style>
