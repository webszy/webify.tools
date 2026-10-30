<script setup lang="ts">
defineProps<{ kind: 'text' | 'file' }>()
const { t } = useI18n()
</script>

<template>
  <div class="redaction-notice">
    <div class="privacy-badges">
      <span><UIcon name="i-lucide-monitor" aria-hidden="true" />{{ t('home.localProcessing') }}</span>
      <span><UIcon name="i-lucide-shield-check" aria-hidden="true" />{{ t('pages.redaction.noUpload') }}</span>
    </div>
    <div class="preview-notice">
      <UIcon name="i-lucide-info" aria-hidden="true" />
      <p><strong>{{ t('pages.redaction.safetyTitle') }}</strong> {{ t('pages.redaction.safety') }}<span v-if="kind === 'file'"> {{ t('pages.redaction.officeSafety') }}</span></p>
    </div>
  </div>
</template>

<style scoped>
.redaction-notice { margin: -10px 0 22px; }
.privacy-badges { display: flex; flex-wrap: wrap; gap: 8px 18px; margin-bottom: 14px; }
.privacy-badges span { display: inline-flex; align-items: center; gap: 6px; color: var(--color-secondary); font-size: 12px; line-height: 20px; }
.iconify { flex: 0 0 auto; width: 15px; height: 15px; }
.privacy-badges .iconify { color: var(--color-primary); }
.preview-notice { display: flex; align-items: flex-start; gap: 9px; padding: 12px 14px; border: 1px solid var(--color-outline-variant); border-radius: 12px; background: var(--color-primary-fixed); }
.preview-notice > .iconify { margin-top: 3px; color: var(--color-primary); }
.preview-notice p { margin: 0; font-size: 12px; line-height: 20px; }
.preview-notice strong { color: var(--color-on-surface); font-weight: 600; }
</style>
