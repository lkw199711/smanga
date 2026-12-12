<template>
  <ListPageControls
    class="search-page"
    :class="`search-page--${toolbarVariant}`"
    :variant="toolbarVariant"
    :kind="tab"
    :title="batchKeyword ? `搜索「${batchKeyword}」` : '搜索'"
    :total="loading ? 0 : count"
    :count-label="`共 ${count} 条${resultType}结果`"
    :filter-label="`筛选${resultType}结果`"
    :filter-button-label="batchKeyword ? '筛选' : '搜索'"
    :has-filter="Boolean(batchKeyword)"
    :batch="batch"
    :rows="list"
    :scope="batchKeyword"
    :loading="loading"
    :refresh="refreshBatch"
    @search="submitSearch"
  >
    <template #search="{ submitSearch: applySearch }">
      <ListPageSearch
        v-model="keyword"
        :label="`搜索${resultType}`"
        :placeholder="`输入关键词搜索${resultType}`"
        @search="applySearch"
        @clear="submitSearch"
      />
    </template>

    <template #persistent="{ mobile }">
      <fieldset class="search-tabs" aria-label="搜索类型" :disabled="batch.locked.value">
        <TabsSwitcher v-model="tab" :variant="variant" :tabs="tabs" :segmented="!mobile" />
      </fieldset>
    </template>

    <div ref="listStart" aria-hidden="true" />
    <div class="touch-dom">
      <div v-if="tab === 'manga'" ref="listRef" class="search-grid">
        <MangaCard
          v-for="item in list" v-batch-item="batch.item('manga', item)"
          :key="item.mangaId"
          :item="item"
          :variant="variant"
          @click="go_manga(item)"
          @contextmenu="openThemeContextMenu($event, 'manga', item)"
        />
      </div>
      <div v-else ref="listRef" class="search-chapters">
        <ChapterItem
          v-for="item in list" v-batch-item="batch.item('chapter', item)"
          :key="item.chapterId"
          :item="item"
          :variant="variant"
          :sub="item.latest?.page ? `上次看到第 ${item.latest.page} 页` : '未读'"
          @click="go_read(item)"
          @contextmenu="openThemeContextMenu($event, 'chapter', item)"
        />
      </div>
      <ListSkeleton v-if="loading" />
    </div>

    <MediaPager
      v-if="!loading"
      :page="page"
      :page-size="activePageSize || defaultPageSize"
      :count="count"
      :page-size-config="pageSizes"
      @page-change="page_change"
    />
    <p v-if="searched && !loading && !list.length" class="search-empty">未找到结果</p>
  </ListPageControls>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import ListSkeleton from '@/components/list-skeleton.vue'
import MediaPager from '@/components/media-pager.vue'
import ChapterItem from '@/themes/components/chapter-item.vue'
import ListPageControls from '@/themes/components/list-page-controls.vue'
import ListPageSearch from '@/themes/components/list-page-search.vue'
import MangaCard from '@/themes/components/manga-card.vue'
import TabsSwitcher from '@/themes/components/tabs-switcher.vue'
import { useThemeSearchPage } from '@/themes/composables/use-theme-search-page'
import { openThemeContextMenu } from '@/themes/context-menu'
import { themeState } from '@/themes/store'

const tabs = [
  { label: '漫画', value: 'manga' },
  { label: '章节', value: 'chapter' },
]
const variant = computed(() => themeState.current === 'Legacy' ? 'A' : themeState.current)
const toolbarVariant = computed(() => variant.value.toLowerCase() as Lowercase<typeof variant.value>)
const {
  tab, keyword, batchKeyword, list, page, count, loading, searched, listRef, listStart,
  activePageSize, pageSizes, defaultPageSize, batch, submitSearch, page_change,
  refreshBatch, go_manga, go_read,
} = useThemeSearchPage()
const resultType = computed(() => tab.value === 'manga' ? '漫画' : '章节')
</script>

<style scoped>
.search-page--d { max-width: 120rem; margin-inline: auto; }
.search-tabs { min-width: 0; margin: 0; padding: 0; border: none; }
.search-tabs :deep(.t-tabs) { margin-bottom: 0; }
.search-tabs :deep(.t-tab) { padding-block: 0.8rem; }
.search-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 1.6rem; }
.search-page--a .search-grid {
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  gap: 1.2rem 1.8rem;
}
.search-chapters { display: flex; flex-direction: column; gap: 1rem; margin-bottom: 1.8rem; }
.search-empty { padding: 6rem 0; text-align: center; color: var(--fg2, #6b7280); }
</style>
