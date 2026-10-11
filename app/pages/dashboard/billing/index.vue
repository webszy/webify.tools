<script setup lang="ts">
definePageMeta({ layout: 'dashboard' })
const { t } = useI18n()
usePageSeo({ title: () => t('billing.billingTitle'), robots: 'noindex, nofollow' })
</script>
<template>
  <div><h1>{{ t('billing.billingHeading') }}</h1><BillingAccount /><BillingPlans />  </div>
</template>
