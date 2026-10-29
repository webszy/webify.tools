<script setup lang="ts">
const props = defineProps<{ id: 'increase-video-volume' | 'decrease-video-volume' }>()
const { t, messages, localePath } = useI18n()
const copy = computed(() => messages.value.tools[props.id].content)
const relatedIds = computed(() => [props.id === 'increase-video-volume' ? 'decrease-video-volume' : 'increase-video-volume', 'video-mute', 'video-frame-extractor'] as const)
const { localizedTools } = useLocalizedTools()
const related = computed(() => relatedIds.value.flatMap(id => localizedTools.value.filter(tool => tool.id === id)))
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
    <section>
      <h2>{{ t('pages.loudness.related') }}</h2>
      <ul><li v-for="tool in related" :key="tool.id"><NuxtLink :to="localePath(tool.url)">{{ tool.name }}</NuxtLink></li></ul>
    </section>
    <ToolsFacts :id="id" />
  </div>
</template>

<style scoped>
.loudness-content { min-width: 0; margin-top: 40px; overflow-wrap: anywhere; }
.loudness-content section { margin-top: 28px; }
.loudness-content h2 { margin: 0 0 10px; color: var(--color-on-surface); font-size: 18px; line-height: 1.5; font-weight: 600; }
.loudness-content h3 { margin: 18px 0 7px; color: var(--color-on-surface-variant); font-size: 14px; line-height: 1.5; font-weight: 600; }
.loudness-content ul { display: flex; flex-wrap: wrap; gap: 10px 20px; margin: 0; padding: 0; list-style: none; }
.loudness-content a { color: var(--color-primary); font-size: 13px; line-height: 1.6; text-decoration: underline; text-underline-offset: 3px; }
</style>
