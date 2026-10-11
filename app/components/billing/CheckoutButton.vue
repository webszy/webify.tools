<script setup lang="ts">
defineProps<{ priceCode: string }>()
const config = useRuntimeConfig()
const { t } = useI18n()
</script>
<template><ClientOnly v-if="config.public.clerkConfigured"><BillingClerkCheckoutButton :price-code="priceCode" /><template #fallback><UButton disabled>{{ t('common.loading') }}</UButton></template></ClientOnly><UButton v-else disabled>{{ t('billing.purchasesUnavailable') }}</UButton></template>
