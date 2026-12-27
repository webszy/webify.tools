<script setup lang="ts">
const { localePath, t } = useI18n()
const label = computed(() => t('mcp.badgeLabel'))
</script>

<template>
  <NuxtLink
    class="mcp-ready-badge"
    :to="localePath('/mcp')"
    :aria-label="label"
    :title="label"
    no-prefetch
  >
    <UBadge class="mcp-pill" size="md" variant="subtle" icon="i-lucide-plug" label="MCP Ready" />
  </NuxtLink>
</template>

<style scoped>
.mcp-ready-badge {
  display: flex;
  align-items: center;
  width: fit-content;
  min-height: 32px;
  margin-block: -3px 6px;
  border-radius: 999px;
}
.mcp-pill {
  border-radius: inherit;
  padding: 4px 10px;
  gap: 5px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 20%, transparent);
  background: var(--color-primary-fixed);
  color: var(--color-primary);
  box-shadow: none;
  font-size: 12px;
  font-weight: 600;
}
.mcp-ready-badge:is(:hover, :focus-visible) .mcp-pill {
  border-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-primary-fixed));
}
.mcp-ready-badge:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
@media (max-width: 767px), (pointer: coarse) {
  .mcp-ready-badge { min-height: 44px; margin-block: -8px 0; }
}
</style>
