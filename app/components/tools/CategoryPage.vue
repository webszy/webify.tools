<script setup lang="ts">

import type { ToolCategorySlug } from '~/data/tool-categories'

const props = defineProps<{ category: ToolCategorySlug }>()
useToolStats()
const { t, tp, localePath } = useI18n()
const { localizedTools } = useLocalizedTools()
const categoryCopy = useCategoryCopy(() => props.category)
const categoryTools = computed(() => localizedTools.value.filter(tool => props.category === 'popular-tools'
  ? tool.section === 'popular'
  : tool.category === props.category))

usePageSeo({
  title: () => `${categoryCopy.value.name} | Webify.tools`,
  description: () => categoryCopy.value.description,
})
useBreadcrumbStructuredData(() => [
  { name: t('common.home'), path: localePath('/') },
  { name: categoryCopy.value.name, path: localePath(`/${props.category}`) },
])
</script>

<template>
  <div class="tools-home category-page">
    <nav :aria-label="t('common.breadcrumb')" class="mb-7 text-body-md font-normal">
      <ol class="flex flex-wrap items-center gap-2">
        <li><NuxtLink :to="localePath('/')" class="text-secondary hover:text-on-surface transition-colors">{{ t('common.home') }}</NuxtLink></li>
        <li aria-hidden="true" class="text-outline">/</li>
        <li aria-current="page" class="text-on-surface-variant">{{ categoryCopy.name }}</li>
      </ol>
    </nav>
    <h1 class="category-heading font-semibold">{{ categoryCopy.name }}</h1>
    <p class="text-body-lg text-secondary mb-6">{{ categoryCopy.description }}</p>
    <p class="text-label-sm text-secondary mb-4">{{ tp('common.toolCount', categoryTools.length) }}</p>
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <ToolsCard v-for="tool in categoryTools" :key="tool.url" v-bind="tool" heading-tag="h2" />
    </div>
  </div>
</template>

<style scoped>
.category-heading {
  margin-bottom: 8px;
  overflow-wrap: anywhere;
}

@media (max-width: 639px) {
  .category-page {
    padding-top: 0;
  }
}
</style>
