<script setup lang="ts">
import { tools } from '~/data/tools'
import type Dockbar from '~/components/home/Dockbar.vue'
import { dockSearchKey } from '~/composables/useDockSearch'

const dockbar = useTemplateRef<InstanceType<typeof Dockbar>>('dockbar')
provide(dockSearchKey, () => dockbar.value?.openDockSearch())
const route = useRoute()
const { isAgentMode } = useAgentMode()
const { unprefixedPath } = useLocaleRoute()
const openTool = computed(() => tools.find(tool => tool.status === 'ready'
  && !['sensitive-text-redactor', 'sensitive-file-redactor', 'qr-generator', 'local-llm-hardware-calculator', 'android-tv-debloat'].includes(tool.id)
  && tool.url === unprefixedPath.value.replace(/\/+$/, '')))
const isToolPage = computed(() => /^\/(image|document|text|video|privacy|metadata)-tools\/[^/]+\/?$/.test(unprefixedPath.value))
const isContentPage = computed(() => ['/about', '/faq', '/privacy', '/terms', '/changelog', '/mcp'].includes(unprefixedPath.value))
</script>
<template>
  <div class="tools-layout" :class="{ 'tools-layout-tool': isToolPage, 'tools-layout-agent': isAgentMode }">
    <LazySiteHeader v-if="!isAgentMode" />
    <main class="flex-1" :class="isContentPage ? 'content-page-main' : { container: unprefixedPath !== '/' }">
      <slot />
    </main>
    <template v-if="!isAgentMode">
      <LazySiteFooter />
      <ToolsOpenPixel v-if="openTool" :key="route.path" :tool-id="openTool.id" />
      <LazyHomeDockbar ref="dockbar" />
    </template>
  </div>
</template>

<style scoped>
.tools-layout > main {
  padding-bottom: var(--dock-clearance);
}

.tools-layout-agent > main {
  padding-block: max(24px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-bottom));
}

.content-page-main {
  width: min(80rem, calc(100% - 2rem));
  margin-inline: auto;
  padding-top: 56px;
  min-height: 65vh;
}

.tools-layout-tool {
  background: var(--color-background);
}
</style>
