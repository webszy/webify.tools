<script setup lang="ts">
import type { ToolId } from '~/data/tools'
import { toolGuideCopy, toolGuideLabels, toolGuideLinks } from '~/i18n/tool-guides'

const { id, relatedTitle = '' } = defineProps<{ id: ToolId, relatedTitle?: string }>()
const { locale, messages, localePath } = useI18n()
const guide = computed(() => toolGuideCopy(locale.value, id))
const labels = computed(() => toolGuideLabels[locale.value])
const related = computed(() => guide.value ? toolGuideLinks(guide.value) : [])
</script>

<template>
  <div v-if="guide" class="tool-guide" :data-tool-guide="id">
    <section v-for="section in guide.sections" :key="section.title">
      <h2>{{ section.title }}</h2>
      <p v-if="section.body">{{ section.body }}</p>
      <ul v-if="section.points?.length">
        <li v-for="point in section.points" :key="point">{{ point }}</li>
      </ul>
    </section>
    <section v-if="guide.faq?.length" data-guide-faq>
      <h2>{{ labels.faq }}</h2>
      <details v-for="item in guide.faq" :key="item.question">
        <summary>{{ item.question }}</summary>
        <p>{{ item.answer }}</p>
      </details>
    </section>
    <section v-if="related.length" data-guide-related>
      <h2>{{ relatedTitle || labels.related }}</h2>
      <ul class="guide-related">
        <li v-for="item in related" :key="item.id">
          <NuxtLink :to="localePath(item.url)">{{ messages.tools[item.id].name }}</NuxtLink>
          <p>{{ item.explanation }}</p>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.tool-guide {
  width: 100%;
  min-width: 0;
  max-width: 960px;
  margin: 28px auto 0;
  padding-top: 24px;
  border-top: 1px solid var(--color-outline-variant);
  color: var(--color-secondary);
  font-size: 14px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
.tool-guide section + section { margin-top: 24px; }
.tool-guide h2 { margin: 0 0 10px; color: var(--color-on-surface); font-size: 18px; font-weight: 600; line-height: 1.4; }
.tool-guide p { margin: 0; }
.tool-guide ul { margin: 8px 0 0; padding-inline-start: 20px; list-style: disc; }
.tool-guide li + li { margin-top: 6px; }
.tool-guide details { border-bottom: 1px solid var(--color-outline-variant); }
.tool-guide details p { padding-bottom: 12px; }
.tool-guide summary { min-height: 44px; padding-block: 10px; color: var(--color-on-surface); font-weight: 500; cursor: pointer; }
.tool-guide .guide-related { padding-inline-start: 0; list-style: none; }
.tool-guide .guide-related li + li { margin-top: 10px; }
.guide-related a { color: var(--color-primary); font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
</style>
