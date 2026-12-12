<template>
  <ListPageControls
    class="bookmark-page"
    :class="`bookmark-page--${toolbarVariant}`"
    :variant="toolbarVariant"
    kind="bookmark"
    title="书签"
    :total="count"
    :count-label="`共 ${count} 个书签`"
    filter-label="筛选书签"
    :has-filter="Boolean(appliedKeyword)"
    :batch="batch"
    :rows="list"
    :scope="appliedKeyword"
    :loading="loading"
    :refresh="refreshBatch"
    @search="appliedKeyword = keyword.trim()"
  >
    <template #search="{ submitSearch }">
      <ListPageSearch
        v-model="keyword"
        label="按漫画名称搜索书签"
        placeholder="搜索漫画名称"
        @search="submitSearch"
        @clear="appliedKeyword = ''"
      />
    </template>

    <div ref="listStart" aria-hidden="true" />
    <div class="touch-dom">
      <div ref="listRef" class="bookmark-page-list">
        <BookmarkItem
          v-for="item in list" v-batch-item="batch.item('bookmark', item)"
          :key="item.bookmarkId"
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
    <p v-if="!loading && !list.length" class="bookmark-page-empty">
      {{ appliedKeyword ? '暂无符合筛选条件的书签' : '暂无书签' }}
    </p>
  </ListPageControls>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import bookmarkApi from '@/api/bookmark'
import ListSkeleton from '@/components/list-skeleton.vue'
import MediaPager from '@/components/media-pager.vue'
import BookmarkItem from '@/themes/components/bookmark-item.vue'
import ListPageControls from '@/themes/components/list-page-controls.vue'
import ListPageSearch from '@/themes/components/list-page-search.vue'
import { useGoRead, useListPage } from '@/themes/composables'
import { refreshBatchPage, useBatchSelection } from '@/themes/composables/use-batch-selection'
import { openThemeContextMenu } from '@/themes/context-menu'
import { themeState } from '@/themes/store'
import { themeListKeys } from '@/themes/stores/list-state'

const variant = computed(() => themeState.current === 'Legacy' ? 'A' : themeState.current)
const toolbarVariant = computed(() => variant.value.toLowerCase() as Lowercase<typeof variant.value>)
const keyword = ref('')
const appliedKeyword = ref('')
const cacheKey = computed(() => themeListKeys.route('t-bookmark', appliedKeyword.value))
const listStart = ref<HTMLElement | null>(null)
const listRef = ref<HTMLElement | null>(null)
const batch = useBatchSelection()
const { goRead } = useGoRead({ withPageJump: true, syncGlobalNames: true })

const { page, pageSize, list, count, loading, pageSizes, pageChange } = useListPage({
  kind: 'chapter',
  cacheKey,
  container: listRef,
  layoutHeader: listStart,
  resetDeps: [appliedKeyword],
  loader: async ({ page, pageSize }) => {
    const result = await bookmarkApi.get(page, pageSize, appliedKeyword.value || undefined)
    return { list: result?.list || [], count: Number(result?.count || 0) }
  },
})

function refreshBatch() {
  return refreshBatchPage(pageChange, page.value, () => Math.ceil(count.value / pageSize.value))
}
</script>

<style scoped>
.bookmark-page { max-width: 98rem; margin: 0 auto; }
.bookmark-page--d { max-width: 80rem; }
.bookmark-page-list { display: flex; flex-direction: column; gap: 1rem; }
.bookmark-page-empty { padding: 6rem 0; text-align: center; color: var(--fg2, #6b7280); }
</style>
