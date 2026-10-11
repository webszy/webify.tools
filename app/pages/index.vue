<script setup lang="ts">
import { tools } from '~/data/tools'

const config = useRuntimeConfig()
const query = ref('')
const category = ref('all')
const categories = [
  { value: 'all', label: 'All' },
  { value: 'image-tools', label: 'Image' },
  { value: 'pdf-tools', label: 'PDF' },
  { value: 'video-tools', label: 'Video' },
  { value: 'privacy-tools', label: 'Privacy' },
  { value: 'metadata-tools', label: 'Metadata' },
]
const filteredTools = computed(() => {
  const search = query.value.trim().toLowerCase()
  return tools.filter(tool => (category.value === 'all' || tool.category === category.value)
    && `${tool.name} ${tool.description} ${tool.keywords} ${tool.category}`.toLowerCase().includes(search))
})
const popularTools = computed(() => filteredTools.value.filter(tool => tool.section === 'popular'))
const imageTools = computed(() => filteredTools.value.filter(tool => tool.section === 'image'))
const pdfTools = computed(() => filteredTools.value.filter(tool => tool.section === 'pdf'))
const videoTools = computed(() => filteredTools.value.filter(tool => tool.section === 'video'))
const metadataTools = computed(() => filteredTools.value.filter(tool => tool.section === 'metadata'))
function clearFilters() { query.value = ''; category.value = 'all' }
useSeoMeta({ title: 'Webify.tools — Browser Tools', description: 'Fast utilities for images, videos and everyday web tasks.' })
useHead({ titleTemplate: '%s', link: [{ rel: 'canonical', href: new URL('/en/', config.public.siteUrl).href }] })
</script>

<template>
  <div class="tools-home pt-0">
    <HomeSearch />
    <section class="w-full max-w-7xl mx-auto px-gutter-desktop mb-8" aria-label="Filter tools">
      <div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-6 border-b border-outline-variant/40">
        <div class="flex w-full min-w-0 items-center gap-8 overflow-x-auto sm:w-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button v-for="item in categories" :key="item.value" type="button" :aria-pressed="category === item.value" class="relative shrink-0 min-h-12 py-3 text-body-md transition-colors duration-150 focus-visible:outline-offset-[-2px] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5" :class="category === item.value ? 'text-primary-container font-semibold after:bg-primary-container' : 'text-on-surface-variant font-medium hover:text-primary-container'" @click="category = item.value">{{ item.label }}</button>
        </div>
        <span class="ml-auto shrink-0 py-2 text-body-md text-secondary font-normal" role="status" aria-live="polite">{{ filteredTools.length }} {{ filteredTools.length === 1 ? 'tool' : 'tools' }}</span>
      </div>
    </section>
    <div v-if="!filteredTools.length" class="max-w-md mx-auto p-8 mb-14 rounded-2xl bg-white text-center">
      <UIcon name="i-lucide-search-x" class="size-11 text-outline mb-3" />
      <h2 class="text-headline-md font-semibold">No matching tools found</h2>
      <p class="text-body-sm text-secondary my-4">Try searching for image, video, or frames.</p>
      <button type="button" class="px-4 py-2 rounded-lg bg-on-surface text-white" @click="clearFilters">Clear filters</button>
    </div>
    <ToolsSection v-if="popularTools.length" title="Popular Tools" url="/popular-tools" description="The most frequently used tools for quick edits." :tools="popularTools" featured />
    <ToolsSection v-if="imageTools.length" title="Image Tools" url="/image-tools" hint="Process PNG, JPG, WebP, SVG, and HEIC" :tools="imageTools">
      <div v-if="!query && category === 'all'" class="p-5 rounded-2xl bg-surface-container-low border border-outline-variant/60 flex flex-col justify-between">
        <div><span class="text-label-sm uppercase tracking-wider text-primary font-semibold">Private &amp; Offline</span><h3 class="text-headline-md font-medium mt-1">Works entirely in browser</h3><p class="text-body-sm text-secondary mt-1.5">High quality image processing that works even when you are disconnected from the internet.</p></div>
        <div class="flex items-center gap-2 mt-4 pt-3 text-label-sm text-secondary"><span class="size-2 rounded-full bg-emerald-500" />Zero server upload · Fast processing</div>
      </div>
    </ToolsSection>
    <ToolsSection v-if="pdfTools.length" title="PDF Tools" url="/pdf-tools" description="Organize documents and convert between PDFs and images." hint="Merge, split, and convert PDF files" :tools="pdfTools" />
    <ToolsSection v-if="videoTools.length" title="Video Tools" url="/video-tools" hint="H.264 &amp; WebM browser decoding" :tools="videoTools" />
    <ToolsSection v-if="metadataTools.length" title="Metadata Tools" url="/metadata-tools" description="Inspect image metadata directly in your browser." :tools="metadataTools" />
    <HomePrivacy />
    <HomeArchitecture />
    <HomeUpcoming />
    <HomeFeedback />
  </div>
</template>
