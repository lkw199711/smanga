<template>
  <ListPageControls
    class="history-page"
    :class="`history-page--${variant.toLowerCase()}`"
    :variant="toolbarVariant"
    kind="history"
    title="历史记录"
    :total="count"
    :count-label="`共 ${count} 条历史记录`"
    filter-label="筛选历史记录"
    filter-panel-label="阅读时间"
    :has-filter="Boolean(filters.keyword || filters.days)"
    :batch="batch"
    :rows="list"
    :scope="filterScope"
    :loading="loading"
    :refresh="refreshBatch"
    @search="applyFilters(keyword, filters.days)"
  >
    <template #search="{ submitSearch }">
      <form class="history-search" @submit.prevent="submitSearch">
        <input
          v-model="keyword"
          aria-label="按漫画名称搜索历史记录"
          placeholder="搜索漫画名称"
          enterkeyhint="search"
          maxlength="200"
        />
        <button v-if="keyword" type="button" class="history-search-clear" aria-label="清空搜索" @click="clearKeyword">×</button>
        <button type="submit" class="list-page-action">搜索</button>
      </form>
    </template>

    <template #filter>
      <div class="history-periods" role="group" aria-label="阅读时间">
        <button
          v-for="period in periods"
          :key="period.days"
          type="button"
          class="list-page-action"
          :aria-pressed="filters.days === period.days"
          @click="applyFilters(filters.keyword, period.days)"
        >{{ period.label }}</button>
      </div>
    </template>

    <div ref="listStart" aria-hidden="true" />
    <div class="touch-dom">
      <div ref="listRef" class="history-page-list">
        <HistoryItem
          v-for="item in list" v-batch-item="batch.item('history', item)"
          :key="item.chapterId"
          :item="item"
          :variant="variant"
          @click="goRead(item)"
          @contextmenu="openThemeContextMenu($event, 'chapter', item)"
        />
      </div>
      <ListSkeleton v-if="loading" />
    </div>

    <MediaPager
      v-if="!loading && count > 0"
      :page="page"
      :page-size="pageSize"
      :count="count"
      :page-size-config="pageSizes"
      @page-change="pageChange"
    />
    <p v-if="!loading && !list.length" class="history-page-empty">
      {{ filters.keyword || filters.days ? '暂无符合筛选条件的记录' : '暂无阅读记录' }}
    </p>
  </ListPageControls>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import historyApi from '@/api/history'
import ListSkeleton from '@/components/list-skeleton.vue'
import MediaPager from '@/components/media-pager.vue'
import HistoryItem from '@/themes/components/history-item.vue'
import ListPageControls from '@/themes/components/list-page-controls.vue'
import { useGoRead, useListPage } from '@/themes/composables'
import { refreshBatchPage, useBatchSelection } from '@/themes/composables/use-batch-selection'
import { openThemeContextMenu } from '@/themes/context-menu'
import { themeState } from '@/themes/store'
import { themeListKeys } from '@/themes/stores/list-state'

const periods = [
  { days: 0, label: '全部时间' },
  { days: 1, label: '今天' },
  { days: 7, label: '最近 7 天' },
  { days: 30, label: '最近 30 天' },
] as const
type PeriodDays = typeof periods[number]['days']

const variant = computed(() => themeState.current === 'Legacy' ? 'A' : themeState.current)
const toolbarVariant = computed(() => variant.value.toLowerCase() as Lowercase<typeof variant.value>)
const keyword = ref('')
const filters = ref<{ keyword: string; days: PeriodDays; readSince?: number }>({ keyword: '', days: 0 })
const filterScope = computed(() => JSON.stringify([filters.value.keyword, filters.value.readSince]))
const cacheKey = computed(() => themeListKeys.route('t-history', filters.value.keyword || filters.value.days ? filterScope.value : undefined))
const listStart = ref<HTMLElement | null>(null)
const listRef = ref<HTMLElement | null>(null)
const batch = useBatchSelection()
const { goRead } = useGoRead({ withPageJump: true, syncGlobalNames: true })

const { page, pageSize, list, count, loading, pageSizes, pageChange } = useListPage({
  kind: 'chapter',
  cacheKey,
  container: listRef,
  layoutHeader: listStart,
  estimatedItemHeight: 120,
  resetDeps: [filters],
  loader: async ({ page, pageSize }) => {
    const { keyword, readSince } = filters.value
    const result = await historyApi.get_history(page, pageSize, { keyword: keyword || undefined, readSince })
    return { list: result?.list || [], count: Number(result?.count || 0) }
  },
})

function applyFilters(nextKeyword: string, days: PeriodDays) {
  const name = nextKeyword.trim()
  let readSince: number | undefined
  if (days) {
    const firstDay = new Date()
    firstDay.setHours(0, 0, 0, 0)
    firstDay.setDate(firstDay.getDate() - days + 1)
    readSince = firstDay.getTime()
  }
  if (name === filters.value.keyword && readSince === filters.value.readSince) return
  filters.value = { keyword: name, days, readSince }
}

function clearKeyword() {
  keyword.value = ''
  applyFilters('', filters.value.days)
}

function refreshBatch() {
  return refreshBatchPage(pageChange, page.value, () => Math.ceil(count.value / pageSize.value))
}
</script>

<style scoped>
.history-page { max-width: 98rem; margin: 0 auto; }
.history-page--d { max-width: 80rem; }
.history-page-list { display: flex; flex-direction: column; gap: 1rem; }
.history-page-empty { padding: 6rem 0; text-align: center; color: var(--fg2, #6b7280); }

.history-search {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-width: 0;
  padding: 0.25rem 0.3rem 0.25rem 1rem;
  border: 1px solid var(--list-control-border);
  border-radius: 999px;
  background: var(--list-control-bg);
}
.history-search:focus-within { border-color: var(--list-control-accent); }
.history-search input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--list-control-text);
  font: inherit;
}
.history-search-clear {
  flex: none;
  align-self: stretch;
  width: 2.4rem;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--list-control-text);
  font: inherit;
  cursor: pointer;
}
.history-periods { display: flex; flex-wrap: wrap; gap: 0.5rem; }
</style>
