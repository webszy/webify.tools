<script setup lang="ts">
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { svgAnimationPreviewShell, useSvgAnimationPreview } from '~/composables/useSvgAnimationPreview'
import { svgOutputFilename } from '~/processing/svg/measure'
import { animationPresets, defaultAnimationSettings, defaultPreset, DELAY, DIRECTIONS, DURATION, EASINGS, ITERATIONS, presetIds, type PresetId } from '~/processing/svg-animation/animationPresets'
import { serializeAnimation } from '~/processing/svg-animation/animation'
import { SVG_ANIMATION_MAX_BYTES } from '~/processing/svg-animation/svgElements'
import type { SourceErrorCode, SvgAnimationSource } from '~/processing/svg-animation/source'
import type { SvgWindow } from '~/processing/svg/optimize'

const toolId = 'svg-animation-presets'
const { t, messages, htmlLang, localePath } = useI18n()
const tool = computed(() => messages.value.tools[toolId])
const optimizer = useLocalizedTool('svg-optimizer')
const category = useCategoryCopy('image-tools')
const ui = computed(() => messages.value.pages.svgAnimation)
const content = computed(() => tool.value.content)
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })

const source = shallowRef<SvgAnimationSource | null>(null)
const filename = ref('')
const entry = useTemplateRef<HTMLElement>('entry')
const previewHeading = useTemplateRef<HTMLElement>('previewHeading')
const mode = ref<'file' | 'code'>('file')
const replacing = ref(false)
const inputCode = ref('')
const reading = ref(false)
const error = ref<SourceErrorCode | ''>('')
const preset = ref<PresetId>(defaultPreset)
const settings = reactive({ ...defaultAnimationSettings })
const {
  view, fit, playback, artwork, ready, previewError, preferredReducedMotion, loadFrame, play, pause, replay, reset,
} = useSvgAnimationPreview(source, preset, settings)
const canPlay = computed(() => view.value === 'animated' && Boolean(artwork.value) && !previewError.value)
const playing = computed(() => canPlay.value && playback.value === 'playing')
const toast = useToast()
const downloads = new Map<string, ReturnType<typeof setTimeout>>()
let selection = 0

function stopReading() {
  selection++
  reading.value = false
  error.value = ''
}

function showMode(next: 'file' | 'code') {
  if (next === mode.value) return
  stopReading()
  mode.value = next
}

async function select(read: () => Promise<string> | string, name: string) {
  const token = ++selection
  reading.value = true
  error.value = ''
  try {
    const [input, { prepareSvgAnimationSource }] = await Promise.all([read(), import('~/processing/svg-animation/source')])
    if (token !== selection) return
    source.value = prepareSvgAnimationSource(input, window as unknown as SvgWindow)
    filename.value = name
    replacing.value = false
    inputCode.value = ''
    await nextTick()
    if (token === selection) previewHeading.value?.focus({ preventScroll: true })
  }
  catch (cause) {
    if (token !== selection) return
    const code = cause instanceof Error && 'code' in cause && typeof cause.code === 'string' ? cause.code : ''
    error.value = Object.hasOwn(ui.value.errors, code) ? code as SourceErrorCode : 'unreadable'
  }
  finally {
    if (token === selection) reading.value = false
  }
}

function choose(files: File[]) {
  const file = files[0]
  if (!file) return
  return select(async () => {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8'
    return new TextDecoder(encoding, { fatal: true }).decode(bytes)
  }, file.name)
}

function paste() {
  return select(() => inputCode.value, 'image.svg')
}

function replace() {
  replacing.value = true
  nextTick(() => entry.value?.querySelector<HTMLElement>('textarea, .file-picker button')?.focus())
}

function cancel() {
  stopReading()
  if (!replacing.value) return
  replacing.value = false
  inputCode.value = ''
  nextTick(() => previewHeading.value?.focus({ preventScroll: true }))
}

function releaseDownload(url: string) {
  clearTimeout(downloads.get(url))
  downloads.delete(url)
  URL.revokeObjectURL(url)
}

function remove() {
  stopReading()
  source.value = null
  filename.value = ''
  inputCode.value = ''
  replacing.value = false
  for (const url of downloads.keys()) releaseDownload(url)
  nextTick(() => entry.value?.querySelector<HTMLElement>('textarea, .file-picker button')?.focus())
}

function resetSettings() {
  preset.value = defaultPreset
  Object.assign(settings, defaultAnimationSettings)
}

const mimeTypes = { svg: 'image/svg+xml', css: 'text/css', html: 'text/html' }
type Output = keyof typeof mimeTypes

async function exportFile(type: Output, copy = false) {
  if (!artwork.value || reading.value || previewError.value) return
  try {
    const data = serializeAnimation(type, artwork.value, preset.value, settings, {
      title: tool.value.name,
      lang: htmlLang.value,
      cssHelp: preset.value === 'draw' ? ui.value.cssDrawHelp : ui.value.cssGroupHelp,
    })
    if (copy) {
      await navigator.clipboard.writeText(data)
      toast.add({ title: ui.value.copied, color: 'success' })
      return
    }
    const url = URL.createObjectURL(new Blob([data], { type: `${mimeTypes[type]};charset=utf-8` }))
    downloads.set(url, setTimeout(() => releaseDownload(url), 60_000))
    const link = document.createElement('a')
    link.href = url
    link.download = svgOutputFilename(filename.value, `-animated.${type}`)
    document.body.appendChild(link)
    try { link.click() }
    finally { link.remove() }
  }
  catch {
    toast.add({ title: copy ? ui.value.copyFailed : ui.value.downloadFailed, color: 'error' })
  }
}

const seconds = computed(() => new Intl.NumberFormat(htmlLang.value, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
onBeforeUnmount(() => {
  selection++
  for (const url of downloads.keys()) releaseDownload(url)
})
</script>

<template>
  <TransformToolPage :title="content.heading" :description="tool.description" :category-name="category.name" category-path="/image-tools">
    <section v-if="!source || replacing" ref="entry" class="svg-animation-entry" :aria-label="ui.inputModes">
      <div class="svg-animation-modes" role="group" :aria-label="ui.inputModes">
        <button type="button" :aria-pressed="mode === 'file'" @click="showMode('file')">
          <UIcon name="i-lucide-upload" aria-hidden="true" /> {{ ui.upload }}
        </button>
        <button type="button" :aria-pressed="mode === 'code'" @click="showMode('code')">
          <UIcon name="i-lucide-code-xml" aria-hidden="true" /> {{ ui.paste }}
        </button>
      </div>
      <FilePicker
        v-if="mode === 'file'" accept=".svg" :max-file-size="SVG_ANIMATION_MAX_BYTES" :disabled="reading"
        :primary-text="ui.drop" :detail-text="ui.limits" :trust-text="ui.privacy"
        @select="choose" @invalid="stopReading"
      />
      <form v-else class="svg-animation-paste" @submit.prevent="paste">
        <label for="svg-animation-code">{{ ui.code }}</label>
        <textarea
          id="svg-animation-code" v-model="inputCode" rows="6" required spellcheck="false" autocapitalize="off"
          placeholder="<svg xmlns=&quot;http://www.w3.org/2000/svg&quot;>…</svg>" :disabled="reading"
        />
        <div class="svg-animation-paste-actions">
          <button type="submit" class="tool-page-button tool-page-button-primary" :disabled="reading || !inputCode.trim()">{{ ui.load }}</button>
          <p>{{ ui.privacy }}</p>
        </div>
      </form>
      <div v-if="reading || replacing" class="svg-animation-entry-status">
        <p v-if="reading" role="status">{{ ui.reading }}</p>
        <button type="button" class="tool-page-button tool-page-button-quiet" @click="cancel">{{ t('common.cancel') }}</button>
      </div>
      <p v-if="error" class="svg-animation-error" role="alert">{{ ui.errors[error] }}</p>
    </section>

    <section v-if="source" class="svg-animation-workspace" :aria-label="tool.name">
      <div class="svg-animation-preview">
        <div class="svg-animation-preview-tools">
          <h2 ref="previewHeading" tabindex="-1">{{ ui.preview }}</h2>
          <div class="svg-animation-modes" role="group" :aria-label="ui.preview">
            <button type="button" :aria-pressed="view === 'original'" @click="view = 'original'">{{ ui.original }}</button>
            <button type="button" :aria-pressed="view === 'animated'" @click="view = 'animated'">{{ ui.animated }}</button>
          </div>
        </div>
        <iframe
          class="svg-animation-stage" :title="view === 'original' ? ui.original : ui.animated"
          sandbox="allow-same-origin" :srcdoc="svgAnimationPreviewShell" tabindex="-1" @load="loadFrame"
        />
        <div class="svg-animation-actions" role="group" :aria-label="ui.playback">
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!canPlay" @click="playing ? pause() : play()">
            <UIcon :name="playing ? 'i-lucide-pause' : 'i-lucide-play'" aria-hidden="true" />{{ playing ? ui.pause : ui.play }}
          </button>
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!canPlay" @click="replay">
            <UIcon name="i-lucide-rotate-ccw" aria-hidden="true" />{{ ui.replay }}
          </button>
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!canPlay || playback === 'stopped'" @click="reset">
            <UIcon name="i-lucide-square" aria-hidden="true" />{{ ui.reset }}
          </button>
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!ready" @click="fit = !fit">
            <UIcon :name="fit ? 'i-lucide-scan' : 'i-lucide-maximize'" aria-hidden="true" />{{ fit ? ui.actualSize : ui.fit }}
          </button>
        </div>
        <div class="svg-animation-source">
          <div class="svg-animation-file">
            <p class="svg-animation-filename" :title="filename">{{ filename }}</p>
            <p>{{ ui.dimensions }} {{ source.dimensions || ui.auto }} <span aria-hidden="true">·</span> viewBox {{ source.viewBox || ui.auto }}</p>
          </div>
          <div class="svg-animation-actions">
            <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="replacing" @click="replace">{{ t('common.replace') }}</button>
            <button type="button" class="tool-page-button tool-page-button-quiet" @click="remove">{{ ui.remove }}</button>
          </div>
        </div>
        <p v-if="source.cleaned" class="svg-animation-note" role="status">{{ ui.cleaned }}</p>
        <p v-if="previewError" class="svg-animation-error" role="alert">{{ ui.previewFailed }}</p>
        <p v-else-if="ready && !artwork" class="svg-animation-note" role="status">{{ preset === 'draw' ? ui.drawUnavailable : ui.wrapUnavailable }}</p>
        <p v-else-if="ready && preferredReducedMotion && playback === 'stopped'" class="svg-animation-note" role="status">{{ ui.reducedMotion }}</p>
        <span class="sr-only" role="status">{{ ready ? ui.ready : ui.reading }}</span>
      </div>

      <aside class="svg-animation-settings" aria-labelledby="svg-animation-settings-heading">
        <h2 id="svg-animation-settings-heading">{{ ui.settings }}</h2>
        <fieldset>
          <legend>{{ ui.preset }}</legend>
          <div class="svg-animation-presets">
            <label v-for="id in presetIds" :key="id">
              <input v-model="preset" class="sr-only" type="radio" name="svg-animation-preset" :value="id">
              <span><UIcon :name="animationPresets[id].icon" aria-hidden="true" />{{ content.effects[id].name }}</span>
            </label>
          </div>
        </fieldset>
        <div class="svg-animation-controls">
          <div v-for="range in [{ key: 'duration', limits: DURATION }, { key: 'delay', limits: DELAY }] as const" :key="range.key" class="svg-animation-range">
            <label :for="`svg-animation-${range.key}`">{{ ui[range.key] }}</label>
            <output :for="`svg-animation-${range.key}`">{{ t('pages.svgAnimation.seconds', { value: seconds.format(settings[range.key]) }) }}</output>
            <input
              :id="`svg-animation-${range.key}`" v-model.number="settings[range.key]" type="range" v-bind="range.limits"
              :aria-valuetext="t('pages.svgAnimation.seconds', { value: seconds.format(settings[range.key]) })"
            >
          </div>
          <label for="svg-animation-easing">{{ ui.easing }}</label>
          <select id="svg-animation-easing" v-model="settings.easing">
            <option v-for="value in EASINGS" :key="value" :value="value">{{ ui.easings[value] }}</option>
          </select>
          <label for="svg-animation-iterations">{{ ui.iterations }}</label>
          <select id="svg-animation-iterations" v-model="settings.iterations">
            <option v-for="value in ITERATIONS" :key="value" :value="value">{{ ui.repeats[value] }}</option>
          </select>
          <label for="svg-animation-direction">{{ ui.direction }}</label>
          <select id="svg-animation-direction" v-model="settings.direction">
            <option v-for="value in DIRECTIONS" :key="value" :value="value">{{ ui.directions[value] }}</option>
          </select>
        </div>
        <button type="button" class="tool-page-button tool-page-button-quiet" @click="resetSettings">{{ ui.resetSettings }}</button>
      </aside>

      <section class="svg-animation-export" aria-labelledby="svg-animation-export-heading">
        <h2 id="svg-animation-export-heading">{{ ui.export }}</h2>
        <div class="svg-animation-actions">
          <button type="button" class="tool-page-button tool-page-button-primary" :disabled="!artwork || reading || previewError" @click="exportFile('svg')">
            <UIcon name="i-lucide-download" aria-hidden="true" />{{ ui.downloadSvg }}
          </button>
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!artwork || reading || previewError" @click="exportFile('css', true)">{{ ui.copyCss }}</button>
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!artwork || reading || previewError" @click="exportFile('css')">{{ ui.downloadCss }}</button>
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!artwork || reading || previewError" @click="exportFile('html', true)">{{ ui.copyHtml }}</button>
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!artwork || reading || previewError" @click="exportFile('html')">{{ ui.downloadHtml }}</button>
        </div>
      </section>
    </section>

    <ToolsFacts :id="toolId" :omit="['how']" />
    <div class="svg-animation-guide">
      <section>
        <h2>{{ content.howTitle }}</h2>
        <ol><li v-for="step in content.steps" :key="step">{{ step }}</li></ol>
        <p><NuxtLink :to="localePath('/image-tools/svg-optimizer')">{{ optimizer.name }}</NuxtLink> {{ content.optimizerHelp }}</p>
      </section>
      <section>
        <h2>{{ content.effectsTitle }}</h2>
        <dl><div v-for="id in presetIds" :key="id"><dt>{{ content.effects[id].name }}</dt><dd>{{ content.effects[id].use }}</dd></div></dl>
      </section>
      <section>
        <h2>{{ content.formatsTitle }}</h2>
        <p>{{ content.formats }}</p>
      </section>
      <section>
        <h2>{{ content.faqTitle }}</h2>
        <div v-for="item in content.faq" :key="item.question" class="svg-animation-faq">
          <h3>{{ item.question }}</h3>
          <p>{{ item.answer }}</p>
        </div>
      </section>
    </div>
  </TransformToolPage>
</template>

<style scoped>
.svg-animation-entry { width: 100%; max-width: 960px; margin-inline: auto; display: grid; justify-items: start; gap: 10px; }
.svg-animation-entry > .file-picker, .svg-animation-entry > form { width: 100%; min-width: 0; }
.svg-animation-entry-status, .svg-animation-paste-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.svg-animation-paste, .svg-animation-settings, .svg-animation-export {
  min-width: 0; padding: 16px; border: 1px solid var(--color-outline-variant); border-radius: 16px; background: white;
}
.svg-animation-paste { display: grid; gap: 8px; }
.svg-animation-paste label, .svg-animation-settings :is(label, legend) { color: var(--color-on-surface); font-size: 13px; font-weight: 500; }
.svg-animation-paste textarea, .svg-animation-controls select {
  min-width: 0; width: 100%; padding: 8px 10px; border: 1px solid var(--color-outline-variant); border-radius: 8px; background: #f7f8fa; font-size: 13px;
}
.svg-animation-paste textarea { resize: vertical; font-family: monospace; }
.svg-animation-workspace { margin-top: 16px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.svg-animation-preview { min-width: 0; }
.svg-animation-preview-tools, .svg-animation-source { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px 10px; }
.svg-animation-preview-tools { margin-bottom: 8px; }
.svg-animation-workspace h2, .svg-animation-guide h2 { font-size: 17px; line-height: 1.4; font-weight: 600; color: var(--color-on-surface); }
.svg-animation-preview-tools h2:focus { outline: none; }
.svg-animation-modes {
  display: flex; flex-wrap: wrap; min-width: 0; padding: 3px; gap: 2px; border: 1px solid var(--color-outline-variant); border-radius: 10px; background: #f7f8fa;
}
.svg-animation-modes button {
  display: inline-flex; align-items: center; gap: 5px; padding: 6px 9px; min-height: 34px; border-radius: 7px;
  color: var(--color-secondary); font-size: 13px; font-weight: 500; overflow-wrap: anywhere;
}
.svg-animation-modes button[aria-pressed="true"] { background: white; color: var(--color-on-surface); box-shadow: 0 1px 3px rgb(15 23 42 / 12%); }
.svg-animation-modes .iconify, .svg-animation-presets .iconify { width: 15px; height: 15px; flex: 0 0 15px; }
.svg-animation-stage {
  display: block; width: 100%; height: clamp(250px, 53vw, 410px); border: 1px solid var(--color-outline-variant); border-radius: 16px;
  background: conic-gradient(#edf0f5 25%, #fafbfc 0 50%, #edf0f5 0 75%, #fafbfc 0) 0 0 / 20px 20px;
}
.svg-animation-source { padding-top: 6px; border-top: 1px solid var(--color-outline-variant); }
.svg-animation-file { flex: 1 1 150px; min-width: 0; }
.svg-animation-file p { overflow-wrap: anywhere; font-size: 12px; }
.svg-animation-file .svg-animation-filename { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; color: var(--color-on-surface); }
.svg-animation-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 4px; }
.svg-animation-settings { align-self: start; display: grid; gap: 12px; }
.svg-animation-settings fieldset { min-width: 0; }
.svg-animation-presets { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 5px; margin-top: 5px; }
.svg-animation-presets span {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 47px; height: 100%;
  padding: 4px; border: 1px solid var(--color-outline-variant); border-radius: 8px; cursor: pointer; text-align: center;
  font-size: 12px; line-height: 1.25; overflow-wrap: anywhere;
}
.svg-animation-presets input:checked + span {
  border-color: var(--color-primary-container); color: var(--color-primary); background: color-mix(in srgb, var(--color-primary-container) 7%, white);
}
.svg-animation-presets input:focus-visible + span { outline: 2px solid var(--color-primary-container); outline-offset: 1px; }
.svg-animation-controls, .svg-animation-range { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, max-content); align-items: center; gap: 6px 10px; }
.svg-animation-range { grid-column: 1 / -1; gap: 2px 6px; }
.svg-animation-range input { grid-column: 1 / -1; width: 100%; min-width: 0; min-height: 28px; accent-color: var(--color-primary-container); }
.svg-animation-range output { font-size: 13px; color: var(--color-secondary); font-variant-numeric: tabular-nums; }
.svg-animation-controls select { min-height: 40px; }
.svg-animation-settings > button { justify-self: start; }
.svg-animation-export { grid-column: 1 / -1; display: grid; gap: 8px; }
p.svg-animation-error { color: var(--color-error); }
p.svg-animation-note { margin-top: 6px; }
.svg-animation-guide { margin-top: 28px; display: grid; gap: 24px; font-size: 14px; line-height: 1.6; color: var(--color-secondary); overflow-wrap: anywhere; }
.svg-animation-guide section h2 { margin-bottom: 8px; }
.svg-animation-guide a { color: var(--color-primary); text-decoration: underline; }
.svg-animation-guide ol { padding-inline-start: 20px; margin-bottom: 8px; list-style-type: decimal; }
.svg-animation-guide dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 20px; }
.svg-animation-guide dt, .svg-animation-guide h3 { color: var(--color-on-surface); font-weight: 600; }
.svg-animation-faq + .svg-animation-faq { margin-top: 10px; }
@media (min-width: 880px) {
  .svg-animation-workspace { grid-template-columns: minmax(0, 1fr) minmax(300px, 36%); }
  .svg-animation-presets span { min-height: 52px; }
}
@media (max-width: 639px) {
  .svg-animation-modes button, .svg-animation-controls select { min-height: 44px; }
  .svg-animation-range input { min-height: 36px; }
  .svg-animation-settings { padding: 12px; }
}
@media (max-width: 420px) {
  .svg-animation-presets { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .svg-animation-guide dl { grid-template-columns: minmax(0, 1fr); }
  .svg-animation-workspace .tool-page-button { padding-inline: 9px; }
}
@media (max-width: 359px) {
  .svg-animation-controls:lang(es) { grid-template-columns: minmax(0, 1fr); }
}
</style>
