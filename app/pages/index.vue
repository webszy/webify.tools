<script setup lang="ts">
import type { ToolCategorySlug } from '~/data/tool-categories'

const { t, tp } = useI18n()
const { localizedTools } = useLocalizedTools()
const { localizedCategories } = useLocalizedCategories()
const query = ref('')
const category = ref('all')
const filterSlugs = ['image-tools', 'document-tools', 'video-tools', 'privacy-tools', 'metadata-tools'] as const satisfies readonly ToolCategorySlug[]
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
const popularTools = computed(() => filteredTools.value.filter(tool => tool.section === 'popular'))
const imageTools = computed(() => filteredTools.value.filter(tool => tool.section === 'image'))
const documentTools = computed(() => filteredTools.value.filter(tool => tool.section === 'document'))
const videoTools = computed(() => filteredTools.value.filter(tool => tool.section === 'video'))
const metadataTools = computed(() => filteredTools.value.filter(tool => tool.section === 'metadata'))
function clearFilters() { query.value = ''; category.value = 'all' }
usePageSeo({
  title: () => t('home.seoTitle'),
  description: () => t('home.seoDescription'),
})
</script>

<template>
  <div class="tools-home pt-0">
    <HomeSearch />
    <section class="w-full max-w-7xl mx-auto px-gutter-desktop mb-8" :aria-label="t('home.filterTools')">
      <div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-6 border-b border-outline-variant/40">
        <div class="flex w-full min-w-0 items-center gap-8 overflow-x-auto sm:w-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button v-for="item in filterCategories" :key="item.value" type="button" :aria-pressed="category === item.value" class="relative shrink-0 min-h-12 py-3 text-body-md transition-colors duration-150 focus-visible:outline-offset-[-2px] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5" :class="category === item.value ? 'text-primary-container font-semibold after:bg-primary-container' : 'text-on-surface-variant font-medium hover:text-primary-container'" @click="category = item.value">{{ item.label }}</button>
        </div>
        <span class="ml-auto shrink-0 py-2 text-body-md text-secondary font-normal" role="status" aria-live="polite">{{ tp('common.toolCount', filteredTools.length) }}</span>
      </div>
    </section>
    <div v-if="!filteredTools.length" class="max-w-md mx-auto p-8 mb-14 rounded-2xl bg-white text-center">
      <UIcon name="i-lucide-search-x" class="size-11 text-outline mb-3" />
      <h2 class="text-headline-md font-semibold">{{ t('home.emptyTitle') }}</h2>
      <p class="text-body-sm text-secondary my-4">{{ t('home.emptyBody') }}</p>
      <button type="button" class="px-4 py-2 rounded-lg bg-on-surface text-white" @click="clearFilters">{{ t('common.clearFilters') }}</button>
    </div>
    <ToolsSection v-if="popularTools.length" :title="copyFor('popular-tools').name" url="/popular-tools" :description="t('home.popularDescription')" :tools="popularTools" featured />
    <ToolsSection v-if="imageTools.length" :title="copyFor('image-tools').name" url="/image-tools" :hint="copyFor('image-tools').hint" :tools="imageTools">
      <div v-if="!query && category === 'all'" class="p-5 rounded-2xl bg-surface-container-low border border-outline-variant/60 flex flex-col justify-between min-w-0">
        <div><span class="text-label-sm uppercase tracking-wider text-primary font-semibold">{{ t('home.privateKicker') }}</span><h3 class="text-headline-md font-medium mt-1">{{ t('home.privateTitle') }}</h3><p class="text-body-sm text-secondary mt-1.5">{{ t('home.privateBody') }}</p></div>
        <div class="flex items-center gap-2 mt-4 pt-3 text-label-sm text-secondary"><span class="size-2 shrink-0 rounded-full bg-emerald-500" />{{ t('home.privateMeta') }}</div>
      </div>
    </ToolsSection>
    <ToolsSection v-if="documentTools.length" :title="copyFor('document-tools').name" url="/document-tools" :description="t('home.documentDescription')" :hint="copyFor('document-tools').hint" :tools="documentTools" />
    <ToolsSection v-if="videoTools.length" :title="copyFor('video-tools').name" url="/video-tools" :hint="copyFor('video-tools').hint" :tools="videoTools" />
    <ToolsSection v-if="metadataTools.length" :title="copyFor('metadata-tools').name" url="/metadata-tools" :description="t('home.metadataDescription')" :tools="metadataTools" />
    <HomePrivacy />
    <HomeArchitecture />
    <HomeUpcoming />
    <HomeFeedback />
  </div>
</template>
