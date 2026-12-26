<script setup lang="ts">
import { formatBinaryBytes } from '~/processing/image-compression/image'
import { formatVideoDuration } from '~/processing/video-mute/inspect'
import type { LoudnessMode } from '~/processing/video-loudness/types'

const props = defineProps<{ mode: LoudnessMode }>()
const { t, htmlLang } = useI18n()
const {
  file, analysis, result, settingsChanged, sourceUrl, target, numericTarget, validTarget, phase, busy, error,
  byteLimit, offlineReady, direction, expectedChange, canProcess, select, analyze, process, cancel, reset,
} = useVideoLoudness(() => props.mode)
const preset = ref('-16')
const sourcePlayer = useTemplateRef<HTMLVideoElement>('sourcePlayer')
const resultPlayer = useTemplateRef<HTMLVideoElement>('resultPlayer')
const replaceInput = useTemplateRef<HTMLInputElement>('replaceInput')
const sourceBroken = ref(false)
const resultBroken = ref(false)
const settingsId = useId()
const copy = (key: string) => t(`pages.loudness.${key}`)
const errorText = computed(() => error.value ? t(`pages.loudness.errors.${error.value}`, { size: formatBinaryBytes(byteLimit.value) }) : '')
const directionText = computed(() => direction.value === 'at-target'
  ? copy('atTarget') : direction.value ? copy(`${props.mode}Direction`) : '')
const duration = computed(() => analysis.value?.source.duration ? formatVideoDuration(analysis.value.source.duration) : '')
const extraTracks = computed(() => analysis.value && (analysis.value.source.audioCount > 1 || analysis.value.source.videoCount > 1))
const number = computed(() => new Intl.NumberFormat(htmlLang.value, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
function measure(value: number, unit = 'LUFS') { return `${number.value.format(value)} ${unit}` }
function change(value: number) { return `${value > 0 ? '+' : ''}${measure(value, 'LU')}` }
function pauseBoth() { sourcePlayer.value?.pause(); resultPlayer.value?.pause() }
function pick(files: File[]) {
  const selected = files[0]
  if (!selected) return
  pauseBoth()
  sourceBroken.value = false
  resultBroken.value = false
  void select(selected)
}
function replace(event: Event) {
  const input = event.target as HTMLInputElement
  const selected = input.files?.[0]
  input.value = ''
  if (selected) pick([selected])
}
function invalid(event: { code: 'type' | 'size' | 'count' }) {
  error.value = event.code === 'size' ? 'too-large' : 'unsupported'
}
function choosePreset(event: Event) {
  preset.value = (event.target as HTMLSelectElement).value
  if (preset.value !== 'custom') target.value = Number(preset.value)
}
function startProcess() { pauseBoth(); resultBroken.value = false; void process() }
function resetTool() { pauseBoth(); reset(); preset.value = '-16'; sourceBroken.value = false; resultBroken.value = false }
onBeforeUnmount(pauseBoth)
</script>

<template>
  <div class="loudness-tool" :data-mode="mode" :data-phase="phase" :data-busy="busy" :aria-busy="busy">
    <div v-if="!file" class="loudness-entrance">
      <FilePicker
        accept="video/mp4,video/webm,.mp4,.webm"
        :max-file-size="byteLimit"
        :primary-text="copy('select')"
        :detail-text="t('pages.loudness.formats', { size: formatBinaryBytes(byteLimit) })"
        :trust-text="copy('privacy')"
        @select="pick"
        @invalid="invalid"
      />
    </div>

    <section v-else class="loudness-workspace">
      <div class="loudness-preview-column">
        <h2>{{ copy('original') }}</h2>
        <div class="loudness-stage">
          <video
            v-if="!sourceBroken"
            ref="sourcePlayer"
            :key="sourceUrl"
            :src="sourceUrl"
            :aria-label="copy('original')"
            controls
            playsinline
            preload="metadata"
            @play="resultPlayer?.pause()"
            @error="sourceBroken = true"
          />
          <p v-else class="loudness-preview-error">{{ copy('previewUnavailable') }}</p>
        </div>
        <div class="tool-page-file-row">
          <h3 translate="no" :title="file.name">{{ file.name }}</h3>
          <button class="tool-page-button tool-page-button-quiet tool-page-file-action" type="button" data-action="replace" @click="replaceInput?.click()">{{ t('common.replaceVideo') }}</button>
          <input ref="replaceInput" class="loudness-replace-input" type="file" accept="video/mp4,video/webm,.mp4,.webm" :aria-label="t('common.replaceVideo')" data-action="replace-input" @change="replace">
        </div>
        <p class="tool-page-file-meta">
          {{ formatBinaryBytes(file.size) }}<template v-if="duration"> · {{ copy('duration') }}: {{ duration }}</template>
          <template v-if="analysis"> · {{ analysis.source.width }} × {{ analysis.source.height }}</template>
        </p>
      </div>

      <form class="loudness-panel" @submit.prevent="startProcess">
        <h2>{{ copy('settings') }}</h2>
        <dl v-if="analysis" class="loudness-measurements">
          <div><dt>{{ copy('originalLoudness') }}</dt><dd data-value="original">{{ measure(analysis.measurement.inputI) }}</dd></div>
          <div><dt>{{ copy('targetLoudness') }}</dt><dd data-value="target">{{ validTarget ? measure(numericTarget) : '—' }}</dd></div>
          <div><dt>{{ copy('expected') }}</dt><dd data-value="expected">{{ expectedChange != null ? change(expectedChange) : '—' }}</dd></div>
        </dl>
        <fieldset :disabled="busy" class="loudness-settings">
          <label :for="`${settingsId}-preset`">{{ copy('targetLoudness') }}</label>
          <select :id="`${settingsId}-preset`" :value="preset" data-setting="preset" @change="choosePreset">
            <option value="-14">−14 LUFS</option>
            <option value="-16">−16 LUFS ({{ copy('default') }})</option>
            <option value="-23">−23 LUFS</option>
            <option value="custom">{{ copy('custom') }}</option>
          </select>
          <template v-if="preset === 'custom'">
            <label :for="`${settingsId}-target`">{{ copy('customLabel') }}</label>
            <input :id="`${settingsId}-target`" v-model="target" type="number" min="-36" max="-5" step="0.1" inputmode="decimal" :aria-invalid="!validTarget" :aria-describedby="`${settingsId}-range`" data-setting="target">
            <p :id="`${settingsId}-range`">{{ copy('range') }}</p>
          </template>
        </fieldset>
        <p v-if="directionText" class="loudness-direction" :data-direction="direction" role="status">{{ directionText }}</p>
        <p class="loudness-hint">{{ copy('safety') }}</p>
        <p v-if="extraTracks && analysis" class="loudness-hint loudness-direction">{{ t('pages.loudness.extraTracks', { audio: analysis.source.audioCount, video: analysis.source.videoCount }) }}</p>
        <p class="loudness-hint">{{ copy('primaryTrack') }}</p>
        <button type="submit" class="tool-page-button tool-page-button-primary loudness-process" :disabled="!canProcess" data-action="process">
          <UIcon :name="mode === 'increase' ? 'i-lucide-volume-2' : 'i-lucide-volume-1'" aria-hidden="true" />{{ copy(mode) }}
        </button>
        <button v-if="!analysis && !busy" type="button" class="tool-page-button tool-page-button-quiet" data-action="retry" @click="analyze">{{ copy('retry') }}</button>
      </form>
    </section>

    <div v-if="busy" class="loudness-status" role="status" aria-live="polite">
      <p>{{ copy(phase) }}</p>
      <progress :aria-label="copy('progress')" />
      <button type="button" class="tool-page-button tool-page-button-quiet" data-action="cancel" @click="cancel">{{ t('common.cancel') }}</button>
    </div>
    <p v-if="errorText" class="loudness-error" :data-loudness-error="error" role="alert">{{ errorText }}</p>
    <p v-else-if="settingsChanged" class="loudness-hint" role="status">{{ t('common.processAgain') }}</p>

    <section v-if="result" class="loudness-result" aria-labelledby="loudness-result-heading">
      <h2 id="loudness-result-heading">{{ copy('resultTitle') }}</h2>
      <div class="loudness-workspace">
        <div class="loudness-preview-column">
          <h3>{{ copy('processed') }}</h3>
          <div class="loudness-stage">
            <video
              v-if="!resultBroken"
              ref="resultPlayer"
              :key="result.url"
              :src="result.url"
              :aria-label="copy('processed')"
              controls
              playsinline
              preload="metadata"
              @play="sourcePlayer?.pause()"
              @error="resultBroken = true"
            />
            <p v-else class="loudness-preview-error">{{ copy('previewUnavailable') }}</p>
          </div>
          <div class="tool-page-file-row"><h3 translate="no" :title="result.name">{{ result.name }}</h3></div>
          <p class="tool-page-file-meta">{{ formatBinaryBytes(result.size) }} · {{ result.summary.container === 'mp4' ? 'MP4 · AAC' : 'WebM · Opus' }} · 48 kHz</p>
        </div>
        <div class="loudness-panel">
          <dl class="loudness-measurements">
            <div><dt>{{ copy('originalLoudness') }}</dt><dd>{{ measure(result.original.inputI) }}</dd></div>
            <div><dt>{{ copy('resultTarget') }}</dt><dd>{{ measure(result.target) }}</dd></div>
            <div><dt>{{ copy('actual') }}</dt><dd data-value="actual">{{ measure(result.actual.inputI) }}</dd></div>
            <div><dt>{{ copy('change') }}</dt><dd data-value="change">{{ change(result.actual.inputI - result.original.inputI) }}</dd></div>
            <div><dt>{{ copy('truePeak') }}</dt><dd data-value="true-peak">{{ measure(result.actual.inputTP, 'dBTP') }}</dd></div>
            <div><dt>{{ copy('outputSize') }}</dt><dd>{{ formatBinaryBytes(result.size) }}</dd></div>
          </dl>
          <p class="loudness-hint">{{ copy('resultNote') }}</p>
          <p class="loudness-hint">{{ copy(result.normalization === 'dynamic' ? 'dynamic' : 'linear') }}</p>
          <p v-if="result.limited" class="loudness-direction loudness-hint" data-result-limited>{{ copy('limited') }}</p>
          <a :href="result.url" :download="result.name" class="tool-page-button tool-page-button-primary loudness-process" data-action="download"><UIcon name="i-lucide-download" aria-hidden="true" />{{ copy('download') }}</a>
        </div>
      </div>
    </section>
    <button v-if="file && !busy" type="button" class="tool-page-button tool-page-button-quiet loudness-reset" data-action="reset" @click="resetTool">{{ copy('another') }}</button>
    <p class="loudness-offline" :data-offline-ready="offlineReady">{{ copy(offlineReady ? 'offlineReady' : 'offlineNote') }}</p>
  </div>
</template>

<style scoped>
.loudness-tool, .loudness-entrance { width: 100%; max-width: 960px; min-width: 0; margin-inline: auto; }
.loudness-workspace { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; align-items: start; }
.loudness-preview-column { min-width: 0; }
.loudness-tool h2, .loudness-tool h3 { margin: 0 0 12px; color: var(--color-on-surface); font-size: 16px; font-weight: 600; line-height: 1.5; }
.loudness-stage { display: flex; align-items: center; justify-content: center; width: 100%; min-width: 0; aspect-ratio: 16 / 9; overflow: hidden; border: 1px solid var(--color-outline-variant); border-radius: 20px; background: #0b0d11; }
.loudness-stage video { display: block; width: 100%; height: 100%; min-width: 0; object-fit: contain; }
.loudness-tool .loudness-preview-error { padding: 24px; color: #cbd5e1; text-align: center; }
.loudness-replace-input { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.loudness-panel { min-width: 0; padding: 20px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 20px; background: #fff; box-shadow: 0 2px 8px rgb(15 23 42 / 3%); }
.loudness-measurements { display: grid; gap: 10px; margin: 0 0 20px; }
.loudness-measurements > div { display: flex; align-items: baseline; justify-content: space-between; gap: 8px 12px; flex-wrap: wrap; }
.loudness-measurements dt { min-width: 0; color: var(--color-secondary); font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
.loudness-measurements dd { margin: 0; color: var(--color-on-surface); font-size: 13px; font-weight: 500; line-height: 1.5; font-variant-numeric: tabular-nums; }
.loudness-settings { display: grid; gap: 8px; min-width: 0; margin: 0; padding: 0; border: 0; }
.loudness-settings label { color: var(--color-on-surface); font-size: 13px; line-height: 1.5; }
.loudness-settings select, .loudness-settings input { width: 100%; min-width: 0; min-height: 44px; padding: 10px; border: 1px solid var(--color-outline-variant); border-radius: 9px; background: var(--color-surface-container-low); color: var(--color-on-surface); font: inherit; font-size: 13px; }
.loudness-settings :focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.loudness-tool .loudness-settings p, .loudness-tool .loudness-hint { color: var(--color-secondary); font-size: 12px; line-height: 1.6; }
.loudness-tool .loudness-hint { margin-top: 12px; }
.loudness-tool .loudness-direction { margin-top: 12px; color: var(--color-on-surface-variant); font-size: 13px; line-height: 1.6; }
.loudness-process { width: 100%; margin-top: 18px; }
.loudness-status { margin-top: 20px; padding: 16px 20px; border: 1px solid var(--color-outline-variant); border-radius: 14px; background: #fff; }
.loudness-status progress { display: block; width: 100%; height: 5px; margin: 14px 0 8px; accent-color: var(--color-primary-container); }
.loudness-tool .loudness-error { margin-top: 16px; color: var(--color-error); font-size: 13px; line-height: 1.6; overflow-wrap: anywhere; }
.loudness-result { margin-top: 28px; padding-top: 24px; border-top: 1px solid var(--color-outline-variant); }
.loudness-result > h2 { font-size: 18px; }
.loudness-reset { margin-top: 16px; }
.loudness-tool .loudness-offline { margin-top: 16px; font-size: 12px; line-height: 1.6; }
@media (min-width: 960px) { .loudness-workspace { grid-template-columns: minmax(0, 1.6fr) minmax(280px, 1fr); } }
@media (max-width: 639px) { .loudness-workspace { gap: 18px; } .loudness-panel { padding: 16px; border-radius: 18px; } .loudness-stage { border-radius: 18px; } }
</style>
