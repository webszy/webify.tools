<script setup lang="ts">
import type { ToolCategorySlug } from '~/data/tool-categories'

const { t, tp } = useI18n()
useToolStats()
const { localizedTools } = useLocalizedTools()
const { localizedCategories } = useLocalizedCategories()
const query = ref('')
const category = ref('all')
const filterSlugs = ['image-tools', 'document-tools', 'text-tools', 'video-tools', 'privacy-tools', 'metadata-tools'] as const satisfies readonly ToolCategorySlug[]
const filterCategories = computed(() => [
  { value: 'all', label: t('home.all') },
  ...filterSlugs.map((slug) => {
    const item = localizedCategories.value.find(entry => entry.slug === slug)!
    return { value: slug, label: item.short }
  }),
])
function copyFor(slug: ToolCategorySlug) {
  return localizedCategories.value.find(entry => entry.slug === slug)!
}
const filteredTools = computed(() => {
  const search = query.value.trim().toLowerCase()
  return localizedTools.value.filter(tool => (category.value === 'all' || tool.category === category.value)
    && (!search || tool.searchText.includes(search)))
})
const availableTools = computed(() => filteredTools.value.filter(tool => tool.status === 'ready'))
const comingTools = computed(() => filteredTools.value.filter(tool => tool.status === 'coming'))
// The existing section is a manual selection, independent of popularity data.
const featuredTools = computed(() => availableTools.value.filter(tool => tool.section === 'popular'))
const imageTools = computed(() => availableTools.value.filter(tool => tool.category === 'image-tools'))
const documentTools = computed(() => availableTools.value.filter(tool => tool.category === 'document-tools'))
const textTools = computed(() => availableTools.value.filter(tool => tool.category === 'text-tools'))
const videoTools = computed(() => availableTools.value.filter(tool => tool.category === 'video-tools'))
const privacyTools = computed(() => availableTools.value.filter(tool => tool.category === 'privacy-tools'))
const metadataTools = computed(() => availableTools.value.filter(tool => tool.category === 'metadata-tools'))
function clearFilters() { query.value = ''; category.value = 'all' }
usePageSeo({
  title: () => t('home.seoTitle'),
  description: () => t('home.seoDescription'),
})
</script>

<template>
  <div class="tools-home pt-0">
    <HomeSearch />
    <section class="home-filters w-full max-w-7xl mx-auto px-gutter-desktop mb-8" :aria-label="t('home.filterTools')">
      <div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-6 border-b border-outline-variant/40">
        <div class="flex w-full min-w-0 items-center gap-8 overflow-x-auto sm:w-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button v-for="item in filterCategories" :key="item.value" type="button" :aria-pressed="category === item.value" class="relative shrink-0 min-h-12 py-3 text-body-md transition-colors duration-150 focus-visible:outline-offset-[-2px] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5" :class="category === item.value ? 'text-primary-container font-semibold after:bg-primary-container' : 'text-on-surface-variant font-medium hover:text-primary-container'" @click="category = item.value">{{ item.label }}</button>
        </div>
        <span class="ml-auto flex flex-wrap justify-end gap-x-2 shrink-0 py-2 text-body-md text-secondary font-normal" role="status" aria-live="polite">
          <span>{{ tp('common.availableToolCount', availableTools.length) }}</span>
          <span v-if="comingTools.length">· {{ tp('common.comingToolCount', comingTools.length) }}</span>
        </span>
      </div>
    </section>
    <div v-if="!filteredTools.length" class="max-w-md mx-auto p-8 mb-14 rounded-2xl bg-white text-center">
      <UIcon name="i-lucide-search-x" class="size-11 text-outline mb-3" />
      <h2 class="text-headline-md font-semibold">{{ t('home.emptyTitle') }}</h2>
      <p class="text-body-sm text-secondary my-4">{{ t('home.emptyBody') }}</p>
      <button type="button" class="px-4 py-2 rounded-lg bg-on-surface text-white" @click="clearFilters">{{ t('common.clearFilters') }}</button>
    </div>
    <ToolsSection v-if="featuredTools.length" :title="copyFor('popular-tools').name" url="/popular-tools" :description="t('home.featuredDescription')" :tools="featuredTools" featured />
    <ToolsSection v-if="imageTools.length" :title="copyFor('image-tools').name" url="/image-tools" :hint="copyFor('image-tools').hint" :tools="imageTools" />
    <ToolsSection v-if="documentTools.length" :title="copyFor('document-tools').name" url="/document-tools" :description="t('home.documentDescription')" :hint="copyFor('document-tools').hint" :tools="documentTools" />
    <ToolsSection v-if="textTools.length" :title="copyFor('text-tools').name" url="/text-tools" :description="copyFor('text-tools').description" :hint="copyFor('text-tools').hint" :tools="textTools" />
    <ToolsSection v-if="videoTools.length" :title="copyFor('video-tools').name" url="/video-tools" :hint="copyFor('video-tools').hint" :tools="videoTools" />
    <ToolsSection v-if="privacyTools.length" :title="copyFor('privacy-tools').name" url="/privacy-tools" :hint="copyFor('privacy-tools').hint" :tools="privacyTools" />
    <ToolsSection v-if="metadataTools.length" :title="copyFor('metadata-tools').name" url="/metadata-tools" :description="t('home.metadataDescription')" :tools="metadataTools" />
    <ToolsSection v-if="comingTools.length" :title="t('common.comingSoon')" :description="t('home.comingSoonDescription')" :tools="comingTools" />
    <HomePrivacy />
    <HomeUpcoming />
    <HomeFeedback />
  </div>
</template>

<style scoped>
@media (min-width: 1024px) and (max-height: 900px) {
  .home-filters { margin-bottom: 24px; }
}
</style>
