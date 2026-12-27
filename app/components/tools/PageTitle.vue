<script setup lang="ts">
import { tools } from '~/data/tools'
import { isPublicMcpTool } from '~/utils/public-mcp-tools'

const { isAgentMode } = useAgentMode()
const { locale, unprefixedPath } = useLocaleRoute()
const showBadge = computed(() => {
  if (isAgentMode.value) return false
  const path = unprefixedPath.value.replace(/\/+$/, '')
  const tool = tools.find(item => item.url === path)
  return !!tool && isPublicMcpTool(locale.value, tool.id)
})
</script>

<template>
  <!-- Keep the page's native H1 and its scoped styles, without a wrapper. -->
  <slot />
  <McpReadyBadge v-if="showBadge" />
</template>
