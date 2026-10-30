<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { RedactionMatch, RedactionReviewState } from './redaction'
import type { RedactionLocation } from '~/processing/redaction/types'

const props = withDefaults(defineProps<{
  state: RedactionReviewState
  matches?: readonly RedactionMatch[]
  error?: string
  showApply?: boolean
  disabled?: boolean
  busyText?: string
  applyDisabled?: boolean
}>(), { matches: () => [], error: '', showApply: true, disabled: false, busyText: '', applyDisabled: false })
const emit = defineEmits<{
  'update:matches': [matches: RedactionMatch[]]
  'cancel': []
  'apply': []
  'retry': []
}>()
const { t, htmlLang } = useI18n()
const id = useId()
const page = ref(0)
const pageSize = 50
const pageCount = computed(() => Math.max(1, Math.ceil(props.matches.length / pageSize)))
const visibleMatches = computed(() => props.matches.slice(page.value * pageSize, (page.value + 1) * pageSize))
const selected = computed(() => props.matches.filter(match => match.decision === 'redact').length)
watch(pageCount, count => { page.value = Math.min(page.value, count - 1) })
function number(value: number) { return value.toLocaleString(htmlLang.value) }
function locationLabel(location?: RedactionLocation) {
  if (!location) return ''
  if (location.kind === 'text') return t('pages.redaction.textLocation', { line: location.line ?? 1, column: location.column ?? 1 })
  if (location.kind === 'csv') return t('pages.redaction.csvLocation', { row: location.row ?? 1, column: location.column ?? 1 })
  if (location.kind === 'json') return location.path ?? '$'
  if (location.kind === 'word') return t('pages.redaction.wordLocation', { part: location.part ?? '', paragraph: location.paragraph ?? 1 })
  return `${location.sheet ?? ''}${location.cell ? `!${location.cell}` : ''}`
}
</script>

<template>
  <section class="review-panel" :data-state="state" :aria-labelledby="`${id}-title`" :aria-busy="state === 'scanning'">
    <div class="review-heading">
      <h2 :id="`${id}-title`">{{ t('pages.redaction.reviewTitle') }}</h2>
      <span v-if="state === 'completed'">{{ t('common.done') }}</span>
      <span v-else-if="state === 'scanning'">{{ t('common.processing') }}</span>
      <span v-else-if="state !== 'review' && state !== 'error'">{{ t('pages.redaction.notScanned') }}</span>
    </div>
    <template v-if="state === 'review' || state === 'completed'">
      <div class="review-summary" role="status">
        <span>{{ t('pages.redaction.total', { count: number(matches.length) }) }}</span>
        <span>{{ t('pages.redaction.redacted', { count: number(selected) }) }}</span>
        <span :class="{ 'has-kept': matches.length > selected }">{{ t('pages.redaction.kept', { count: number(matches.length - selected) }) }}</span>
      </div>
      <button v-if="matches.length && state === 'review'" type="button" class="tool-page-button tool-page-button-quiet" :disabled="disabled" @click="emit('update:matches', matches.map(match => ({ ...match, decision: 'redact' })))">{{ t('pages.redaction.selectAll') }}</button>
      <ul class="match-list">
        <li v-for="match in visibleMatches" :key="match.id">
          <div><strong>{{ match.type === 'manual' ? t('pages.redaction.manualType') : t(`pages.redaction.types.${match.type}`) }}</strong><p class="matched-value">{{ match.maskedPreview }}</p><p>{{ locationLabel(match.location) }}</p><small>{{ t(`pages.redaction.confidences.${match.confidence}`) }}</small></div>
          <label><input type="checkbox" :checked="match.decision === 'redact'" :disabled="disabled || state === 'completed'" @change="emit('update:matches', matches.map(item => item.id === match.id ? { ...item, decision: ($event.target as HTMLInputElement).checked ? 'redact' : 'keep' } : item))"><span>{{ match.decision === 'redact' ? t('pages.redaction.redactMatch') : t('pages.redaction.keepMatch') }}</span></label>
        </li>
      </ul>
      <div v-if="pageCount > 1" class="review-pagination">
        <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="page === 0" @click="page--">{{ t('pages.redaction.previous') }}</button>
        <span>{{ t('pages.redaction.matchPage', { start: number(page * pageSize + 1), end: number(Math.min(matches.length, (page + 1) * pageSize)), count: number(matches.length) }) }}</span>
        <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="page + 1 >= pageCount" @click="page++">{{ t('pages.redaction.next') }}</button>
      </div>
      <p v-if="!matches.length" class="review-empty">{{ t('pages.redaction.noSensitive') }}</p>
      <button v-if="showApply && state === 'review'" type="button" class="tool-page-button tool-page-button-primary" :disabled="disabled || applyDisabled" @click="emit('apply')">{{ t('pages.redaction.apply') }}</button>
    </template>
    <div v-else-if="state === 'scanning'" class="review-placeholder" role="status">
      <UIcon name="i-lucide-loader-circle" class="review-spinner" aria-hidden="true" />
      <p>{{ busyText || t('pages.redaction.scanning') }}</p>
      <button type="button" class="tool-page-button tool-page-button-quiet" @click="emit('cancel')">{{ t('common.cancel') }}</button>
    </div>
    <div v-else-if="state === 'error'" class="review-placeholder" role="alert">
      <UIcon name="i-lucide-circle-alert" aria-hidden="true" /><p>{{ error }}</p>
      <button type="button" class="tool-page-button tool-page-button-quiet" @click="emit('retry')">{{ t('common.tryAgain') }}</button>
    </div>
    <div v-else class="review-placeholder">
      <UIcon name="i-lucide-scan-text" aria-hidden="true" />
      <p>{{ state === 'selected' ? t('pages.redaction.noFilePreview') : t('pages.redaction.reviewStates.empty') }}</p>
    </div>
  </section>
</template>

<style scoped>
.review-panel { min-width: 0; padding: 20px; border: 1px solid var(--color-outline-variant); border-radius: 17px; background: var(--color-surface-container-lowest); }
.review-heading { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px; }
.review-heading h2 { margin: 0; font-size: 15px; line-height: 22px; font-weight: 600; }
.review-heading > span { color: var(--color-secondary); font-size: 12px; }
.review-placeholder { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; min-height: 142px; padding: 20px 0 4px; text-align: center; }
.review-placeholder > .iconify { width: 26px; height: 26px; color: var(--color-outline); }
.review-placeholder p { max-width: 460px; }
.match-list { display: grid; gap: 12px; padding: 0; margin: 18px 0; list-style: none; }
.match-list li { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--color-outline-variant); }
.match-list li > div { min-width: 0; flex: 1 1 180px; overflow-wrap: anywhere; }
.match-list strong { font-size: 13px; }
.matched-value { white-space: pre-wrap; }
.match-list label { display: flex; align-items: center; gap: 8px; min-height: 44px; font-size: 13px; }
.match-list input { width: 16px; height: 16px; accent-color: var(--color-primary); }
.review-empty { padding-block: 18px; }
.review-summary, .review-pagination { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-top: 12px; color: var(--color-secondary); font-size: 12px; }
.has-kept { color: var(--color-tertiary); font-weight: 600; }
.match-list small { color: var(--color-secondary); font-size: 11px; }
.review-spinner { animation: review-spin 1s linear infinite; }
@keyframes review-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .review-spinner { animation: none; } }
@media (max-width: 639px) { .review-panel { padding: 16px; } }
</style>
