<template>
  <ListPageControls
    class="manga-list-controls"
    :class="{ 'manga-list-controls--full-titles': titleLines === 'all' }"
    :style="{ '--manga-title-lines': titleLines === 'all' ? undefined : titleLines }"
    kind="manga"
    :variant="variant"
    :title="title"
    :total="total"
    :count-label="`共 ${total} 部漫画`"
    filter-label="筛选漫画"
    filter-panel-label="排序方式"
    :has-filter="Boolean(appliedKeyword) || order !== 'updateTimeDesc'"
    :batch="batch"
    :rows="rows"
    :scope="scope"
    :loading="loading"
    :refresh="refresh"
    @search="emit('search')"
  >
    <template #actions="{ mobile, disabled }">
      <MangaListLayoutToggle v-if="mobile" class="list-page-action" icon-only :disabled="disabled" />
    </template>
    <template #search="{ submitSearch }">
      <slot name="search" :submit-search="submitSearch" :clear-keyword="clearKeyword" />
    </template>
    <template #filter><slot name="sort" /></template>
    <span class="manga-list-controls__rem" aria-hidden="true" />
    <slot />
  </ListPageControls>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { mangaListTitlePreference } from '@/store'
import type { BatchRow, BatchSelection } from '@/views/composables/use-batch-selection'
import ListPageControls from './list-page-controls.vue'
import MangaListLayoutToggle from './manga-list-layout-toggle.vue'

const props = defineProps<{
  variant: 'a' | 'b' | 'd'
  automaticTitleLines: 1 | 2
  title: string
  total: number
  appliedKeyword: string
  order: string
  batch: BatchSelection
  rows: BatchRow[]
  scope: string
  loading: boolean
  refresh: () => unknown | Promise<unknown>
}>()
const titleLines = computed(() => mangaListTitlePreference.value === 'auto'
  ? props.automaticTitleLines : mangaListTitlePreference.value)
const keyword = defineModel<string>('keyword', { required: true })
const emit = defineEmits<{ search: [] }>()

function clearKeyword() {
  keyword.value = ''
  emit('search')
}
</script>

<style>
.manga-list-controls__rem {
  position: absolute;
  width: 0;
  height: 1rem;
  visibility: hidden;
  pointer-events: none;
}

.manga-list-pagination {
  display: flow-root;
  min-height: calc(8rem + max(32px, 3.6rem));
}
.list-page-controls--mobile .manga-list-pagination { min-height: 4.8rem; }
.manga-list-controls.list-page-controls--mobile .media-pager { margin-top: 1.2rem; }

.list-page-header--mobile .list-page-search-field :is(.ta-search-submit, .tb-search-submit) { padding: 0.5rem 1rem; }
@media (max-width: 374px) {
  .list-page-header--mobile .list-page-search-field :is(.ta-search, .tb-search) { gap: 0.3rem; padding-inline-start: 0.7rem; }
  .list-page-header--mobile .list-page-search-field :is(.ta-search-submit, .tb-search-submit) { padding-inline: 0.6rem; }
}

@supports selector(:has(*)) {
  :is(.style-a-mobile, .style-b-mobile, .style-d-mobile):has(.manga-list-pagination)
    > :is(.sa-mobile-main, .sb-mobile-main, .sd-mobile-main) {
    padding-bottom: 0;
  }

  :is(.style-a-mobile, .style-b-mobile, .style-d-mobile):has(.manga-list-pagination)
    > :is(.sa-mobile-nav-bar, .sb-mobile-nav-bar, .sd-mobile-nav-bar) {
    position: relative;
    flex: none;
    padding-bottom: max(0.8rem, env(safe-area-inset-bottom, 0px));
  }
}
</style>
