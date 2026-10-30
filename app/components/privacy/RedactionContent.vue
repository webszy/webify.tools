<script setup lang="ts">
const props = defineProps<{ kind: 'text' | 'file' }>()
const { t, localePath, messages } = useI18n()
const copy = computed(() => messages.value.tools[props.kind === 'text' ? 'sensitive-text-redactor' : 'sensitive-file-redactor'].content)
const related = computed(() => props.kind === 'text' ? 'sensitive-file-redactor' : 'sensitive-text-redactor')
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
    <section>
      <h2>{{ t('pages.redaction.related') }}</h2>
      <div class="related-links">
        <NuxtLink :to="localePath(`/privacy-tools/${related}`)">{{ messages.tools[related].name }}<UIcon name="i-lucide-arrow-up-right" aria-hidden="true" /></NuxtLink>
        <NuxtLink :to="localePath('/privacy-tools/screenshot-redactor')">{{ messages.tools['screenshot-redactor'].name }}<UIcon name="i-lucide-arrow-up-right" aria-hidden="true" /></NuxtLink>
        <NuxtLink :to="localePath('/privacy-tools/remove-metadata')">{{ messages.tools['remove-metadata'].name }}<UIcon name="i-lucide-arrow-up-right" aria-hidden="true" /></NuxtLink>
      </div>
    </section>
    <p><a href="/licenses/sensitive-redactor.txt" target="_blank" rel="noopener">{{ t('pages.redaction.licenses') }}</a></p>
  </div>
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
.related-links { display: grid; gap: 8px; }
.related-links a { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; min-height: 44px; padding: 10px 14px; border: 1px solid var(--color-outline-variant); border-radius: 10px; background: white; font-size: 13px; overflow-wrap: anywhere; transition: border-color 180ms ease; }
.related-links a:hover { border-color: var(--color-primary); }
.related-links span { color: var(--color-secondary); font-size: 11px; }
.related-links .iconify { flex: 0 0 auto; width: 15px; height: 15px; margin-left: auto; }
@media (prefers-reduced-motion: reduce) { .related-links a { transition: none; } }
</style>
