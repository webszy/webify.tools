<script setup lang="ts">
import { detectionTypes, type DetectionType, type RedactionOptions, type RedactionStyle } from './redaction'

const options = defineModel<RedactionOptions>({ required: true })
defineProps<{ disabled?: boolean }>()
const { t } = useI18n()
const id = useId()
const styles: RedactionStyle[] = ['replace', 'partial', 'custom']

function toggle(type: DetectionType, checked: boolean) {
  options.value = {
    ...options.value,
    detectionTypes: checked
      ? [...options.value.detectionTypes, type]
      : options.value.detectionTypes.filter(value => value !== type),
  }
}
</script>

<template>
  <section class="redaction-options" :aria-labelledby="`${id}-heading`">
    <h2 :id="`${id}-heading`">{{ t('pages.redaction.options') }}</h2>
    <fieldset :disabled="disabled">
      <legend>{{ t('pages.redaction.detectionTypes') }}</legend>
      <div class="option-row">
        <label v-for="type in detectionTypes" :key="type" class="check-option">
          <input type="checkbox" :checked="options.detectionTypes.includes(type)" :value="type" @change="toggle(type, ($event.target as HTMLInputElement).checked)">
          <span>{{ t(`pages.redaction.types.${type}`) }}</span>
        </label>
      </div>
    </fieldset>
    <fieldset :disabled="disabled">
      <legend>{{ t('pages.redaction.style') }}</legend>
      <div class="option-row">
        <label v-for="style in styles" :key="style" class="check-option">
          <input type="radio" :name="`${id}-style`" :value="style" :checked="options.style === style" @change="options = { ...options, style }">
          <span>{{ t(`pages.redaction.styles.${style}`) }}</span>
        </label>
      </div>
      <div v-if="options.style === 'custom'" class="custom-replacement">
        <label :for="`${id}-replacement`">{{ t('pages.redaction.replacementLabel') }}</label>
        <input :id="`${id}-replacement`" :value="options.replacement" type="text" maxlength="256" autocomplete="off" spellcheck="false" :placeholder="t('pages.redaction.replacementPlaceholder')" @input="options = { ...options, replacement: ($event.target as HTMLInputElement).value }">
      </div>
    </fieldset>
    <p v-if="!options.detectionTypes.length" class="options-warning" role="status">{{ t('pages.redaction.chooseType') }}</p>
  </section>
</template>

<style scoped>
.redaction-options { padding: 20px; border: 1px solid var(--color-outline-variant); border-radius: 17px; background: var(--color-surface-container-lowest); }
.redaction-options h2 { margin: 0 0 16px; font-size: 15px; line-height: 22px; font-weight: 600; }
fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
fieldset + fieldset { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--color-outline-variant); }
legend, .custom-replacement > label { margin-bottom: 6px; color: var(--color-secondary); font-size: 12px; font-weight: 500; }
.option-row { display: flex; flex-wrap: wrap; gap: 0 24px; }
.check-option { display: inline-flex; align-items: center; gap: 8px; min-width: 0; min-height: 44px; font-size: 13px; line-height: 20px; cursor: pointer; }
.check-option span { overflow-wrap: anywhere; }
.check-option input { flex: 0 0 auto; width: 16px; height: 16px; accent-color: var(--color-primary); }
.custom-replacement { display: grid; max-width: 440px; margin-top: 10px; }
.custom-replacement input { width: 100%; min-width: 0; min-height: 44px; padding: 10px 12px; border: 1px solid var(--color-outline-variant); border-radius: 9px; background: var(--color-background); font-size: 14px; }
.options-warning { margin-top: 10px; font-size: 12px; }
@media (max-width: 639px) { .redaction-options { padding: 16px; } .option-row { gap: 0 16px; } }
</style>
