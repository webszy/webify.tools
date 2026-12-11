<script setup lang="ts">
import { calendarDate, calendarTimeZone } from '~/utils/calendar'
import { resolveToolStory, toolStoryBrand, type ToolStory } from '~/utils/tool-story'

const props = defineProps<{ story?: ToolStory }>()
const { t, htmlLang } = useI18n()
const content = computed(() => resolveToolStory(props.story, t('toolStory.defaultTitle')))
const headingId = useId()
const dateLabel = computed(() => {
  const date = content.value?.publishedAt
  return date ? new Intl.DateTimeFormat(htmlLang.value, { dateStyle: 'long', timeZone: calendarTimeZone }).format(calendarDate(date)) : ''
})
</script>

<template>
  <section v-if="content" class="tool-story" :aria-labelledby="headingId">
    <div class="tool-story-brand" lang="en">
      <UIcon name="i-lucide-book-open" aria-hidden="true" />
      {{ toolStoryBrand }}
    </div>
    <h2 :id="headingId">{{ content.title }}</h2>
    <div class="tool-story-body">
      <p v-for="(paragraph, index) in content.paragraphs" :key="index">{{ paragraph }}</p>
    </div>
    <footer v-if="content.author || content.publishedAt || content.source" class="tool-story-credit">
      <span v-if="content.author">{{ content.author }}</span>
      <time v-if="content.publishedAt" :datetime="content.publishedAt">{{ dateLabel }}</time>
      <span v-if="content.source?.attribution">{{ content.source.attribution }}</span>
      <a v-if="content.source" :href="content.source.href" target="_blank" rel="noopener noreferrer">
        {{ content.source.label }} <span aria-hidden="true">↗</span>
      </a>
    </footer>
  </section>
</template>

<style scoped>
.tool-story {
  min-width: 0;
  margin-block-start: var(--spacing-space-2xl);
  padding: clamp(1rem, 3vw, 2rem);
  border-radius: 16px;
  color-scheme: light dark;
  background: light-dark(var(--color-surface-container-low), var(--color-inverse-surface));
  overflow-wrap: anywhere;
}
:root.light .tool-story { color-scheme: light; }
:root.dark .tool-story { color-scheme: dark; }
.tool-story-brand, .tool-story-credit {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--spacing-space-sm);
  color: light-dark(var(--color-secondary), var(--color-secondary-fixed-dim));
}
.tool-story-brand {
  font-size: var(--text-label-sm);
  font-weight: 600;
  letter-spacing: .12em;
}
.tool-story-brand .iconify { width: 1rem; height: 1rem; }
.tool-story h2 {
  margin-block: var(--spacing-space-sm) var(--spacing-space-lg);
  font-size: var(--text-headline-md);
  line-height: var(--text-headline-md--line-height);
  font-weight: 600;
  color: light-dark(var(--color-on-surface), var(--color-inverse-on-surface));
}
.tool-story-body {
  display: grid;
  gap: var(--spacing-space-md);
  max-inline-size: 72ch;
}
.tool-story .tool-story-body p {
  margin: 0;
  font-size: var(--text-body-lg);
  line-height: 1.7;
  color: light-dark(var(--color-on-surface-variant), var(--color-secondary-fixed));
}
.tool-story-credit { margin-block-start: var(--spacing-space-lg); font-size: var(--text-label-md); }
.tool-story-credit a { text-decoration: underline; text-underline-offset: .18em; }
</style>
