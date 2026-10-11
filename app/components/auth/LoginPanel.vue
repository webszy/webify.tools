<script setup lang="ts">
withDefaults(defineProps<{ destination?: string }>(), { destination: '/dashboard' })
const configured = useRuntimeConfig().public.clerkConfigured
const { t } = useI18n()
</script>
<template><ClientOnly v-if="configured"><AuthClerkLoginPanel :destination="destination" /><template #fallback><p role="status">{{ t('auth.loading') }}</p></template></ClientOnly><p v-else class="notice" role="status">{{ t('auth.unavailable') }}</p></template>
