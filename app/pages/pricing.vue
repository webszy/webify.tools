<script setup lang="ts">
const { t } = useI18n()
usePageSeo({ title: () => t('billing.pricingTitle'), description: () => t('billing.pricingBody') })
</script>
<template>
  <div><h1>{{ t('billing.pricingHeading') }}</h1><p>{{ t('billing.pricingBody') }}</p><BillingPlans />  </div>
</template>
