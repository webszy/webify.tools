<script setup lang="ts">
import TransformToolPage from './TransformToolPage.vue'

const props = defineProps<{ id: 'pdf-to-image' | 'image-to-pdf' }>()
const { isAgentMode } = useAgentMode()
const { messages, localePath } = useI18n()
const category = useCategoryCopy('document-tools')
const tool = computed(() => messages.value.tools[props.id])
const other = computed(() => props.id === 'pdf-to-image' ? 'image-to-pdf' : 'pdf-to-image')
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })
</script>

<template>
  <TransformToolPage
    :title="tool.content.heading" :description="tool.description"
    :category-name="category.name" category-path="/document-tools"
  >
    <div v-if="!isAgentMode" class="converter-switch">
      <NuxtLink :to="localePath(`/document-tools/${other}`)" class="tool-page-button tool-page-button-quiet">
        <UIcon name="i-lucide-arrow-right-left" aria-hidden="true" />{{ messages.tools[other].name }}
      </NuxtLink>
    </div>

    <div class="converter">
      <slot />
    </div>

    <ToolsFacts v-if="!isAgentMode" :id="id" />
    <section v-if="!isAgentMode" class="converter-faq">
      <h2>{{ tool.content.faqTitle }}</h2>
      <dl>
        <div v-for="entry in tool.content.faq" :key="entry.question">
          <dt>{{ entry.question }}</dt>
          <dd>{{ entry.answer }}</dd>
        </div>
      </dl>
    </section>
  </TransformToolPage>
</template>

<style scoped>
.converter-switch { margin: -14px 0 14px; }
.converter-switch a { margin-inline-start: -12px; }
.converter { max-width: 960px; margin-inline: auto; overflow-wrap: anywhere; }
.converter :deep(.converter-panel) { display: grid; gap: 16px; margin-top: 18px; padding: clamp(12px, 2.5vw, 20px); border: 1px solid var(--color-outline-variant); border-radius: 17px; background: white; }
.converter :deep(.converter-actions) { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.converter :deep(.converter-actions > *) { max-width: 100%; }
.converter :deep(.converter-heading) { color: var(--color-on-surface); font-size: 17px; font-weight: 600; overflow-wrap: anywhere; }
.converter :deep(.converter-controls) { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 175px), 1fr)); }
.converter :deep(.converter-controls label) { display: grid; align-content: start; gap: 5px; min-width: 0; color: var(--color-on-surface); font-size: 13px; font-weight: 500; }
.converter :deep(.converter-controls select) { width: 100%; min-width: 0; min-height: 44px; padding: 0 8px; border: 1px solid var(--color-outline-variant); border-radius: 8px; background: var(--color-surface-container-low); color: var(--color-on-surface); font: inherit; }
.converter :deep(.converter-controls input[type='range']) { width: 100%; min-height: 40px; accent-color: var(--color-primary-container); }
.converter :deep(.converter-progress) { display: grid; gap: 6px; font-size: 13px; }
.converter :deep(progress) { width: 100%; height: 6px; accent-color: var(--color-primary-container); }
.converter :deep(.converter-alert) { color: var(--color-error); }
.converter :deep(.converter-output) { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; padding: 10px 14px; border: 1px solid var(--color-outline-variant); border-radius: 12px; }
.converter :deep(.converter-output strong) { display: block; overflow-wrap: anywhere; }
.converter-faq { margin: 24px 0 0; padding-top: 24px; border-top: 1px solid var(--color-outline-variant); overflow-wrap: anywhere; }
.converter-faq h2 { font-size: 18px; font-weight: 600; }
.converter-faq dl { display: grid; gap: 16px; margin: 14px 0 0; font-size: 13px; line-height: 1.6; }
.converter-faq dt { font-weight: 600; }
.converter-faq dd { margin: 3px 0 0; color: var(--color-secondary); }
</style>
