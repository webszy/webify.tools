<script setup lang="ts">
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import ToolStory from '~/components/tools/ToolStory.vue'
import PrivacyRedactionLimits from '~/components/privacy/RedactionLimits.vue'
import { REDACTION_LIMITS } from '~/processing/redaction/validation'

definePageMeta({ layout: 'default' })
const { t, htmlLang } = useI18n()
const tool = useLocalizedTool('sensitive-text-redactor')
const category = useCategoryCopy('privacy-tools')
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })
const { input, options, matches, output, errorKey, processing, copied, refresh, updateMatches, addManual, copyResult, clear, cancel } = useTextRedaction()
const editor = useTemplateRef<HTMLTextAreaElement>('editor')
const selection = ref({ start: 0, end: 0 })
const id = useId()
const characters = computed(() => {
  let count = 0
  for (const _character of input.value) count++
  return count.toLocaleString(htmlLang.value)
})
function updateSelection() { selection.value = { start: editor.value?.selectionStart ?? 0, end: editor.value?.selectionEnd ?? 0 } }
function clearInput(all = false) { clear(all); selection.value = { start: 0, end: 0 }; editor.value?.focus() }
</script>

<template>
  <TransformToolPage :title="tool.name" :description="tool.description" :category-name="category.name" category-path="/privacy-tools">
    <PrivacyRedactionNotice kind="text" />
    <form class="text-workspace" :aria-label="t('pages.redaction.textWorkspace')" @submit.prevent="refresh">
      <div class="editors">
        <section class="editor-panel" :aria-labelledby="`${id}-input-label`">
          <div class="editor-bar">
            <label :id="`${id}-input-label`" :for="`${id}-input`">{{ t('pages.redaction.inputText') }}</label>
            <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!input" @click="clearInput()">{{ t('common.clear') }}</button>
          </div>
          <textarea :id="`${id}-input`" ref="editor" v-model="input" :maxlength="REDACTION_LIMITS.textCharacters" class="text-input" data-redaction-input :placeholder="t('pages.redaction.textPlaceholder')" :aria-describedby="`${id}-characters`" autocomplete="off" autocapitalize="off" spellcheck="false" @select="updateSelection" @keyup="updateSelection" @mouseup="updateSelection" />
          <div class="editor-footer"><span :id="`${id}-characters`" data-character-count>{{ t('pages.redaction.characters', { count: characters }) }}</span></div>
        </section>
        <section class="editor-panel output-panel" :aria-labelledby="`${id}-output-label`">
          <div class="editor-bar">
            <h2 :id="`${id}-output-label`">{{ t('pages.redaction.outputText') }}</h2>
            <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="output === null || processing" @click="copyResult"><UIcon name="i-lucide-copy" aria-hidden="true" />{{ copied ? t('pages.redaction.copied') : t('pages.redaction.copy') }}</button>
          </div>
          <textarea v-if="output !== null" :value="output" class="text-input" readonly :aria-labelledby="`${id}-output-label`" data-redaction-output spellcheck="false" />
          <div v-else class="output-empty" role="status">
            <UIcon name="i-lucide-text-cursor-input" aria-hidden="true" />
            <p>{{ processing ? t('pages.redaction.processingText') : t('pages.redaction.liveEmpty') }}</p>
          </div>
          <div class="editor-footer"><span>{{ output !== null ? t('pages.redaction.total', { count: matches.length.toLocaleString(htmlLang) }) : t('pages.redaction.matchesPending') }}</span><span>{{ t('pages.redaction.readOnly') }}</span></div>
        </section>
      </div>
      <p v-if="output !== null && !matches.length" class="action-notice" role="status">{{ t('pages.redaction.noSensitive') }}</p>
      <PrivacyRedactionOptions v-model="options" />
      <PrivacyRedactionLimits kind="text" />
      <div class="text-actions">
        <button type="submit" class="tool-page-button tool-page-button-primary" :disabled="!input || processing"><UIcon name="i-lucide-scan-text" aria-hidden="true" />{{ t('pages.redaction.redactText') }}</button>
        <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!input || selection.end <= selection.start || processing" @click="addManual(selection.start, selection.end)">{{ t('pages.redaction.manual') }}</button>
        <button type="button" class="tool-page-button tool-page-button-quiet" @click="clearInput(true)">{{ t('pages.redaction.clearAll') }}</button>
        <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="output === null || processing" @click="copyResult"><UIcon name="i-lucide-copy" aria-hidden="true" />{{ copied ? t('pages.redaction.copied') : t('pages.redaction.copyResult') }}</button>
      </div>
      <PrivacyRedactionReview v-if="input" :state="errorKey ? 'error' : output !== null ? 'review' : 'scanning'" :matches="matches" :error="errorKey ? t(`pages.redaction.errors.${errorKey}`) : ''" :show-apply="false" @update:matches="updateMatches" @cancel="cancel" @retry="refresh" />
    </form>
    <PrivacyRedactionOffline />
    <ToolStory :story="tool.story" />
    <ToolsFacts id="sensitive-text-redactor" :omit="['how']" />
    <PrivacyRedactionContent kind="text" />
  </TransformToolPage>
</template>

<style scoped>
.text-workspace { display: grid; gap: 18px; }
.editors { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
.editor-panel { display: flex; flex-direction: column; min-width: 0; overflow: hidden; border: 1px solid var(--color-outline-variant); border-radius: 17px; background: var(--color-surface-container-lowest); box-shadow: 0 2px 8px rgb(15 23 42 / 2%); }
.editor-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 8px; min-height: 58px; padding: 6px 10px 6px 18px; border-bottom: 1px solid var(--color-outline-variant); }
.editor-bar label, .editor-bar h2 { margin: 0; font-size: 13px; line-height: 20px; font-weight: 600; }
.editor-bar .tool-page-button { padding-inline: 10px; font-size: 12px; }
.text-input, .output-empty { width: 100%; height: clamp(250px, 34vh, 340px); min-width: 0; }
.text-input { padding: 18px; border: 0; border-radius: 0; background: transparent; color: var(--color-on-surface); font: inherit; font-size: 15px; line-height: 1.75; resize: none; overflow-wrap: anywhere; tab-size: 4; }
.text-input::placeholder { color: var(--color-outline); opacity: 1; }
.text-input:focus { outline: 2px solid var(--color-primary); outline-offset: -3px; }
.output-panel { background: var(--color-surface-container-low); }
.output-empty { display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 10px; padding: 24px; text-align: center; }
.output-empty > .iconify { width: 26px; height: 26px; margin-bottom: 2px; color: var(--color-outline); }
.output-empty strong { font-size: 13px; font-weight: 500; }
.output-empty p { max-width: 260px; font-size: 12px; }
.editor-footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; min-height: 38px; padding: 9px 18px; border-top: 1px solid var(--color-outline-variant); color: var(--color-secondary); font-size: 11px; line-height: 20px; font-variant-numeric: tabular-nums; }
.text-actions { display: flex; flex-wrap: wrap; gap: 4px 8px; }
.action-notice { padding: 12px 14px; border-left: 2px solid var(--color-primary); background: var(--color-primary-fixed); border-radius: 0 8px 8px 0; }
@media (max-width: 767px) { .editors { grid-template-columns: minmax(0, 1fr); gap: 16px; } .text-input, .output-empty { height: 240px; } }
@media (max-width: 479px) { .text-actions .tool-page-button-primary { flex-basis: 100%; } }
</style>
