<script setup lang="ts">
import type { BillingOrderStatusResponse } from '~~/server/types/api'
const route = useRoute()
const { t } = useI18n()
const status = ref(t('billing.confirming'))
const order = typeof route.query.order === 'string' ? route.query.order : ''
let timer: ReturnType<typeof setTimeout> | undefined
let stopped = false
const started = Date.now()
async function poll() {
  if (!order) { status.value = t('billing.missingOrder'); return }
  try {
    const result = await $fetch<BillingOrderStatusResponse>(`/api/billing/orders/${encodeURIComponent(order)}`)
    if (stopped) return
    if (!result.success) throw new Error(result.code)
    if (result.data.status !== 'pending') {
      status.value = result.data.status === 'paid' ? t('billing.confirmed') : t('billing.orderStatus', { status: result.data.status })
      return
    }
    status.value = t('billing.stillConfirming')
  } catch { if (!stopped) status.value = t('billing.confirmRetry') }
  if (stopped) return
  if (Date.now() - started >= 120000) { status.value = t('billing.confirmSlow'); return }
  timer = setTimeout(poll, 2000)
}
onMounted(poll)
onBeforeUnmount(() => { stopped = true; clearTimeout(timer) })
</script>
<template><section class="card"><h1>{{ t('billing.paymentHeading') }}</h1><p role="status">{{ status }}</p><UButton to="/dashboard/billing">{{ t('billing.backToBilling') }}</UButton></section></template>
