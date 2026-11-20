<script setup lang="ts">
const props = defineProps<{ id: 'increase-video-volume' | 'decrease-video-volume' }>()
const { t, messages } = useI18n()
const copy = computed(() => messages.value.tools[props.id].content)
</script>

<template>
  <div class="loudness-content">
    <section><h2>{{ copy.introTitle }}</h2><p>{{ copy.introBody }}</p></section>
    <section><h2>{{ copy.howTitle }}</h2><p>{{ copy.howBody }}</p></section>
    <section><h2>{{ copy.lufsTitle }}</h2><p>{{ copy.lufsBody }}</p></section>
    <section><h2>{{ copy.safetyTitle }}</h2><p>{{ copy.safetyBody }}</p></section>
    <section>
      <h2>{{ copy.faqTitle }}</h2>
      <h3>{{ copy.faqOneQuestion }}</h3><p>{{ copy.faqOneAnswer }}</p>
      <h3>{{ copy.faqTwoQuestion }}</h3><p>{{ copy.faqTwoAnswer }}</p>
    </section>
    <ToolsFacts :id="id" :omit="['how']" />
  </div>
  <ToolsGuide :id="id" :related-title="t('pages.loudness.related')" />
</template>

<style scoped>
.loudness-content { min-width: 0; margin-top: 40px; overflow-wrap: anywhere; }
.loudness-content section { margin-top: 28px; }
.loudness-content h2 { margin: 0 0 10px; color: var(--color-on-surface); font-size: 18px; line-height: 1.5; font-weight: 600; }
.loudness-content h3 { margin: 18px 0 7px; color: var(--color-on-surface-variant); font-size: 14px; line-height: 1.5; font-weight: 600; }
</style>
