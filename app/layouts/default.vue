<script setup lang="ts">
import { tools } from '~/data/tools'

const route = useRoute()
const { unprefixedPath } = useLocaleRoute()
const openTool = computed(() => tools.find(tool => tool.status === 'ready' && tool.url === unprefixedPath.value.replace(/\/+$/, '')))
const isToolPage = computed(() => /^\/(image|document|text|video|privacy|metadata)-tools\/[^/]+\/?$/.test(unprefixedPath.value))
const isContentPage = computed(() => ['/about', '/faq', '/privacy', '/terms'].includes(unprefixedPath.value))
</script>
<template>
  <div class="tools-layout" :class="{ 'tools-layout-tool': isToolPage }">
    <SiteHeader />
    <main class="flex-1" :class="isContentPage ? 'content-page-main' : { container: unprefixedPath !== '/' }">
      <slot />
    </main>
    <ToolsOpenPixel v-if="openTool" :key="route.path" :tool-id="openTool.id" />
    <HomeDockbar />
  </div>
</template>

<style scoped>
.tools-layout > main {
  padding-bottom: var(--dock-clearance);
}

.content-page-main {
  width: min(80rem, calc(100% - 2rem));
  margin-inline: auto;
  padding-top: 56px;
  min-height: 65vh;
}

.tools-layout-tool {
  --color-background: #fbfcfe;
  --color-surface: #fbfcfe;
  background: var(--color-background);
}
</style>
