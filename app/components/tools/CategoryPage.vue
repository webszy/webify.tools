<script setup lang="ts">

import { toolCategories, type ToolCategorySlug } from '~/data/tool-categories'
import { tools } from '~/data/tools'

const { localePath } = useLocaleRoute()

const props = defineProps<{ category: ToolCategorySlug }>()
const config = useRuntimeConfig()
const currentCategory = computed(() => toolCategories.find(item => item.slug === props.category)!)
const categoryTools = computed(() => tools.filter(tool => props.category === 'popular-tools'
  ? tool.section === 'popular'
  : tool.category === props.category))

useSeoMeta({
  title: () => `${currentCategory.value.name} · Webify.tools`,
  description: () => currentCategory.value.description,
})
useHead(() => ({
  titleTemplate: '%s',
  link: [{ rel: 'canonical', href: new URL(`/en/${props.category}`, config.public.siteUrl).href }],
}))
</script>

<template>
  <div class="tools-home category-page">
    <nav aria-label="Breadcrumb" class="mb-7 text-body-md font-normal">
      <ol class="flex items-center gap-2 whitespace-nowrap">
        <li><NuxtLink :to="localePath('/')" class="text-secondary hover:text-on-surface transition-colors">Home</NuxtLink></li>
        <li aria-hidden="true" class="text-outline">/</li>
        <li aria-current="page" class="text-on-surface-variant">{{ currentCategory.name }}</li>
      </ol>
    </nav>
    <h1 class="category-heading font-semibold">{{ currentCategory.name }}</h1>
    <p class="text-body-lg text-secondary mb-6">{{ currentCategory.description }}</p>
    <p class="text-label-sm text-secondary mb-4">{{ categoryTools.length }} {{ categoryTools.length === 1 ? 'tool' : 'tools' }}</p>
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <ToolsCard v-for="tool in categoryTools" :key="tool.url" v-bind="tool" />
    </div>
  </div>
</template>

<style scoped>
.category-heading {
  margin-bottom: 8px;
}

@media (max-width: 639px) {
  .category-page {
    padding-top: 0;
  }
}
</style>
