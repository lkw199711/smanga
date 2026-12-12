<template>
  <ListPageControls
    class="collect-page"
    :class="`collect-page--${toolbarVariant}`"
    :variant="toolbarVariant"
    kind="collect"
    title="收藏"
    :total="loading ? 0 : count"
    :count-label="`共 ${count} ${tab === 'manga' ? '部漫画' : '个章节'}`"
    filter-button-label="排序"
    filter-label="收藏排序"
    filter-panel-label="排序方式"
    :batch="batch"
    :rows="list"
    :scope="tab"
    :loading="loading"
    :refresh="refreshBatch"
  >
    <template #persistent="{ mobile }">
      <fieldset class="collect-tabs" aria-label="收藏类型" :disabled="batch.locked.value">
        <TabsSwitcher v-model="tab" :variant="variant" :tabs="tabs" :segmented="!mobile" />
      </fieldset>
    </template>

    <template v-if="!topbarTab" #filter="{ closeFilter }">
      <SortSelector
        class="collect-sort-select"
        :model-value="orderBy"
        :model="tab"
        aria-label="收藏排序方式"
        @update:model-value="value => selectSort(value, closeFilter)"
      />
    </template>

    <div ref="listStart" aria-hidden="true" />
    <div class="touch-dom">
      <div v-if="tab === 'manga'" ref="listRef" class="collect-grid">
        <div
          v-for="item in list" v-batch-item="batch.item('collect', item)"
          :key="item.collectId"
          class="collect-card"
          @click="goManga(item)"
          @contextmenu="openThemeContextMenu($event, 'manga', item)"
        >
          <MediaCover
            class="collect-cover"
            :variant="variant"
            :seed="Number(item.mangaId || 0)"
            :file="item.mangaCover || ''"
            cover-kind="manga"
            :cover-id="Number(item.mangaId || 0)"
            :cover-version="item.updateTime"
            fit="cover"
          />
          <div class="collect-name">{{ item.mangaName }}</div>
        </div>
      </div>

      <div v-else ref="listRef" class="collect-chapters">
        <ChapterItem
          v-for="item in list" v-batch-item="batch.item('collect', item)"
          :key="item.collectId"
          :item="item"
          :variant="variant"
          :title="variant === 'A' ? undefined : item.mangaName || '未知漫画'"
          :sub="variant === 'A' ? undefined : item.chapterName || '未知章节'"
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
    <p v-if="!loading && !list.length" class="collect-empty">暂无收藏</p>
  </ListPageControls>
</template>

<script setup lang="ts">
import { computed, inject, onScopeDispose, ref } from 'vue'
import { useRouter } from 'vue-router'
import collectApi from '@/api/collect'
import ListSkeleton from '@/components/list-skeleton.vue'
import MediaPager from '@/components/media-pager.vue'
import { userConfig } from '@/store'
import ChapterItem from '@/themes/components/chapter-item.vue'
import ListPageControls from '@/themes/components/list-page-controls.vue'
import MediaCover from '@/themes/components/media-cover.vue'
import SortSelector from '@/themes/components/sort-selector.vue'
import TabsSwitcher from '@/themes/components/tabs-switcher.vue'
import { useCollectionListSync, useGoRead, useListPage } from '@/themes/composables'
import { refreshBatchPage, useBatchSelection } from '@/themes/composables/use-batch-selection'
import { collectionTabKey, type CollectionTab } from '@/themes/composables/use-collection-tab'
import { openThemeContextMenu } from '@/themes/context-menu'
import { themeState } from '@/themes/store'

const tabs = [
  { label: '漫画', value: 'manga' },
  { label: '章节', value: 'chapter' },
]

const variant = computed(() => themeState.current === 'Legacy' ? 'A' : themeState.current)
const toolbarVariant = computed(() => variant.value.toLowerCase() as Lowercase<typeof variant.value>)
const router = useRouter()
const topbarTab = inject(collectionTabKey, null)
const tab = topbarTab ?? ref<CollectionTab>('manga')
if (topbarTab) {
  onScopeDispose(() => { topbarTab.value = 'manga' })
}
const listStart = ref<HTMLElement | null>(null)
const listRef = ref<HTMLElement | null>(null)
const orderBy = computed(() => tab.value === 'manga' ? userConfig.order : userConfig.chapterOrder)
const batch = useBatchSelection()
const { goRead } = useGoRead()

const { page, pageSize, list, count, loading, pageSizes, pageChange } = useListPage({
  kind: tab,
  container: listRef,
  layoutHeader: listStart,
  useItemEstimate: true,
  resetDeps: [tab, orderBy],
  loader: async ({ page, pageSize }) => {
    const result = await collectApi.get(tab.value, page, pageSize, orderBy.value)
    return { list: result?.list || [], count: Number(result?.count || 0) }
  },
})
useCollectionListSync(list, count, () => tab.value)

function selectSort(value: string, closeFilter: () => void) {
  if (tab.value === 'manga') userConfig.order = value
  else userConfig.chapterOrder = value
  closeFilter()
}

function goManga(item: { mangaId?: number }) {
  if (item.mangaId) router.push(`/t/manga/${item.mangaId}`)
}

function refreshBatch() {
  return refreshBatchPage(pageChange, page.value, () => Math.ceil(count.value / pageSize.value))
}
</script>

<style scoped>
.collect-page { max-width: 98rem; margin: 0 auto; }
.collect-page--d { max-width: 120rem; }
.collect-tabs { min-width: 0; margin: 0; padding: 0; border: none; }
.collect-tabs :deep(.t-tabs) { margin-bottom: 0; }
.collect-tabs :deep(.t-tab) { padding-block: 0.8rem; }
.collect-sort-select {
  margin: 0.2rem;
  max-width: calc(100% - 0.4rem);
  border-color: var(--list-control-border);
  color: var(--list-control-text);
  background: var(--list-control-bg);
}

.collect-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 1.6rem; }
.collect-page--a .collect-grid {
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  gap: 1.2rem 1.8rem;
  margin-bottom: 1.8rem;
}
.collect-card { display: flex; flex-direction: column; min-width: 0; cursor: pointer; transition: transform 0.15s; }
.collect-card:hover { transform: translateY(-0.2rem); }
.collect-page--b .collect-card:hover { transform: translateY(-0.3rem); }
.collect-page--d .collect-card {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 1rem;
  background: var(--bg2);
}
.collect-page--d .collect-card:hover { box-shadow: 0 0.4rem 1.2rem rgb(0 0 0 / 6%); }
.collect-cover {
  width: 100%;
  height: auto;
  flex-shrink: 0;
  aspect-ratio: 3 / 4;
  margin-bottom: 0.8rem;
  border-radius: 1rem;
  box-shadow: 0 0.2rem 0.8rem rgb(0 0 0 / 6%);
}
.collect-page--b .collect-cover { border-radius: 1.4rem; box-shadow: 0 0.4rem 1.6rem rgb(0 0 0 / 8%); }
.collect-page--d .collect-cover { margin-bottom: 0; border-radius: 0; box-shadow: none; }
.collect-name {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
  color: var(--list-control-text);
  font-size: 1.3rem;
  font-weight: 500;
  line-height: 1.35;
}
.collect-page--d .collect-name { padding: 0.8rem 1rem; }
.collect-chapters { display: flex; flex-direction: column; gap: 1rem; margin-bottom: 1.8rem; }
.collect-empty { padding: 6rem 0; text-align: center; color: var(--fg2, #6b7280); }

@media (max-width: 76.8rem) {
  .collect-page--a { padding: 0 0.4rem; }
  .collect-page--a .collect-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1.2rem; }
}
@media (max-width: 48rem) {
  .collect-page--a .collect-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4.2rem 1rem; }
  .collect-page--a .collect-name { font-size: 1.2rem; }
}
</style>
