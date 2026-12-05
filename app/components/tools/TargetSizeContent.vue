<script setup lang="ts">
const { messages, localePath } = useI18n()
const { localizedTools } = useLocalizedTools()
const content = computed(() => messages.value.tools['compress-image-to-target-size'].content)
const related = computed(() => Object.entries(content.value.related).flatMap(([id, description]) => {
  const relatedTool = localizedTools.value.find(item => item.id === id && item.status === 'ready' && item.indexable)
  return relatedTool ? [{ id, name: relatedTool.name, url: relatedTool.url, description }] : []
}))
</script>

<template>
  <div class="compress-content" data-tool-editorial="compress-image-to-target-size">
    <section class="compress-content-section">
      <h2>{{ content.introTitle }}</h2>
      <p>{{ content.introBody }}</p>
    </section>
    <section class="compress-content-section">
      <h2>{{ content.howTitle }}</h2>
      <ol>
        <li v-for="(step, id) in content.steps" :key="id">{{ step }}</li>
      </ol>
    </section>
    <section class="compress-content-section">
      <h2>{{ content.presetsTitle }}</h2>
      <p>{{ content.presetsBody }}</p>
    </section>
    <section class="compress-content-section">
      <h2>{{ content.worksTitle }}</h2>
      <p>{{ content.worksBody }}</p>
    </section>
    <section class="compress-content-section">
      <h2 id="target-size-formats">{{ content.formatsTitle }}</h2>
      <table aria-labelledby="target-size-formats">
        <thead>
          <tr>
            <th scope="col">{{ content.columns.format }}</th>
            <th scope="col">{{ content.columns.behavior }}</th>
            <th scope="col">{{ content.columns.use }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, format) in content.formats" :key="format">
            <th scope="row">{{ format }}</th>
            <td>{{ row.behavior }}</td>
            <td>{{ row.use }}</td>
          </tr>
        </tbody>
      </table>
    </section>
    <section class="compress-content-section">
      <h2>{{ content.qualityTitle }}</h2>
      <p>{{ content.qualityBody }}</p>
    </section>
    <section class="compress-content-section">
      <h2>{{ content.limitsTitle }}</h2>
      <p>{{ content.limitsBody }}</p>
    </section>
    <section class="compress-content-section">
      <h2>{{ content.faqTitle }}</h2>
      <details v-for="(item, id) in content.faq" :key="id">
        <summary>{{ item.question }}</summary>
        <p>{{ item.answer }}</p>
      </details>
    </section>
    <section class="compress-content-section">
      <h2>{{ content.relatedTitle }}</h2>
      <ul class="compress-related">
        <li v-for="item in related" :key="item.id">
          <h3><NuxtLink :to="localePath(item.url)">{{ item.name }}</NuxtLink></h3>
          <p>{{ item.description }}</p>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.compress-content {
  min-width: 0;
  margin-top: 32px;
  padding-top: 24px;
  border-top: 1px solid var(--color-outline-variant);
  color: var(--color-secondary);
  font-size: 13px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
.compress-content-section + .compress-content-section { margin-top: 28px; }
.compress-content-section h2 {
  margin: 0 0 10px;
  color: var(--color-on-surface);
  font-size: 18px;
  font-weight: 600;
  line-height: 1.4;
}
.compress-content-section p { margin: 0; }
.compress-content-section ol { margin: 0; padding-inline-start: 22px; list-style: decimal; }
.compress-content-section ol li + li { margin-top: 5px; }
.compress-content-section table { width: 100%; border-collapse: collapse; table-layout: fixed; text-align: start; }
.compress-content-section th,
.compress-content-section td { padding: 9px 10px; border-bottom: 1px solid var(--color-outline-variant); text-align: start; vertical-align: top; }
.compress-content-section thead { background: var(--color-surface-container-lowest); }
.compress-content-section th { color: var(--color-on-surface); font-weight: 600; }
.compress-content-section thead th:first-child { width: 19%; }
.compress-content-section thead th:last-child { width: 30%; }
.compress-content-section details { border-bottom: 1px solid var(--color-outline-variant); }
.compress-content-section details p { padding-bottom: 12px; }
.compress-content-section summary { padding-block: 11px; color: var(--color-on-surface); font-weight: 500; cursor: pointer; }
.compress-related { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
.compress-related h3 { margin: 0 0 2px; font-size: 14px; font-weight: 600; }
.compress-related a { color: var(--color-primary); text-decoration: underline; text-underline-offset: 3px; }
@media (max-width: 479px) {
  .compress-content-section th,
  .compress-content-section td { padding-inline: 4px; }
  .compress-content-section thead th:first-child { width: 25%; }
  .compress-content-section thead th:last-child { width: 36%; }
}
</style>
