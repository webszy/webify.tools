<script setup lang="ts">
import { CHECKOUT_CREDIT_PACK_CONTRACTS } from '~~/shared/billing-catalog'
const plans = Object.entries(CHECKOUT_CREDIT_PACK_CONTRACTS).map(([priceCode, plan]) => ({ priceCode, ...plan }))
const { t, htmlLang } = useI18n()
const money = (amount: number, currency: string) => new Intl.NumberFormat(htmlLang.value, { style: 'currency', currency }).format(amount / 100)
</script>
<template><div class="grid-cards"><article v-for="plan in plans" :key="plan.priceCode" class="card"><h2>{{ t('billing.credits', { count: plan.entitlement.quantity }) }}</h2><p class="price">{{ money(plan.amount, plan.currency) }}</p><p>{{ t('billing.oneTime') }}<br>{{ t('billing.validFor', { days: plan.entitlement.duration_days }) }}</p><BillingCheckoutButton :price-code="plan.priceCode" /></article></div></template>
