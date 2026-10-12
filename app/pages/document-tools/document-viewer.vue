<script setup lang="ts">
import TransformToolPage from '~/components/tools/TransformToolPage.vue'

definePageMeta({ layout: 'default' })
const { t } = useI18n()
const tool = useLocalizedTool('document-viewer')
const category = useCategoryCopy('document-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
  robots: 'noindex',
})

const plannedFormats = ['PDF', 'DOCX', 'XLSX', 'CSV', 'TXT', 'Markdown']
</script>

<template>
  <TransformToolPage
    :title="tool.name"
    :description="tool.description"
    :category-name="category.name"
    category-path="/document-tools"
  >
    <section class="viewer-placeholder" aria-labelledby="viewer-placeholder-title">
      <p class="viewer-soon">{{ t('pages.viewer.soon') }}</p>
      <p id="viewer-placeholder-title" class="viewer-message">{{ t('pages.viewer.message') }}</p>
      <p class="viewer-formats">
        <span class="viewer-formats-label">{{ t('pages.viewer.planned') }}</span>
        {{ plannedFormats.join(' · ') }}
      </p>
    </section>
  </TransformToolPage>
</template>

<style scoped>
.viewer-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 220px;
  padding: 40px 24px;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent);
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 1px 2px rgb(11 28 48 / 5%);
  text-align: center;
}

.viewer-placeholder .viewer-soon {
  margin: 0;
  color: var(--color-primary-container);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: .08em;
  line-height: 16px;
  text-transform: uppercase;
}

.viewer-placeholder .viewer-message {
  margin: 0;
  color: var(--color-on-surface);
  font-size: 16px;
  font-weight: 600;
  line-height: 24px;
  overflow-wrap: anywhere;
}

.viewer-placeholder .viewer-formats {
  max-width: 420px;
  margin: 4px 0 0;
  color: var(--color-secondary);
  font-size: 13px;
  line-height: 20px;
}

.viewer-formats-label {
  display: block;
  margin-bottom: 4px;
  font-size: 12px;
  line-height: 18px;
}
</style>
