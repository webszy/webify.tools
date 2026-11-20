<script setup lang="ts">
const props = defineProps<{ kind: 'text' | 'file' }>()
const { t, messages } = useI18n()
const id = computed(() => props.kind === 'text' ? 'sensitive-text-redactor' : 'sensitive-file-redactor')
const copy = computed(() => messages.value.tools[id.value].content)
</script>

<template>
  <div class="redaction-content">
    <section><h2>{{ copy.aboutTitle }}</h2><p>{{ copy.aboutBody }}</p></section>
    <section><h2>{{ copy.howTitle }}</h2><ol><li v-for="step in copy.steps" :key="step">{{ step }}</li></ol></section>
    <section><h2>{{ copy.dataTitle }}</h2><p>{{ copy.dataBody }}</p></section>
    <section><h2>{{ copy.privacyTitle }}</h2><p>{{ copy.privacyBody }}</p></section>
    <section>
      <h2>{{ copy.faqTitle }}</h2>
      <dl><div v-for="item in copy.faq" :key="item.question"><dt>{{ item.question }}</dt><dd>{{ item.answer }}</dd></div></dl>
    </section>
    <p><a href="/licenses/sensitive-redactor.txt" target="_blank" rel="noopener">{{ t('pages.redaction.licenses') }}</a></p>
  </div>
  <ToolsGuide :id="id" :related-title="t('pages.redaction.related')" />
</template>

<style scoped>
.redaction-content { margin-top: 40px; padding-top: 28px; border-top: 1px solid var(--color-outline-variant); }
section + section { margin-top: 28px; }
.redaction-content h2 { margin: 0 0 10px; font-size: 20px; line-height: 1.4; font-weight: 600; overflow-wrap: anywhere; }
.redaction-content p, li, dd { font-size: 14px; line-height: 1.75; overflow-wrap: anywhere; }
ol { display: grid; gap: 6px; padding-left: 22px; color: var(--color-secondary); list-style: decimal; }
dl { display: grid; gap: 18px; margin: 0; }
dt { font-size: 14px; line-height: 1.6; font-weight: 600; }
dd { margin: 5px 0 0; color: var(--color-secondary); }
</style>
