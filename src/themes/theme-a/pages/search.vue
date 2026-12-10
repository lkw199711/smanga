<template>
  <div class="ta-search-page"
    v-list-swipe="{ page, pageSize: activePageSize || defaultPageSize, total: count, disabled: loading || !batchKeyword || keyword.trim() !== batchKeyword, pageChange: page_change }">
    <div class="ta-page-head"><h1>搜索</h1></div>

    <t-tabs-switcher
      v-model="tab"
      variant="A"
      :tabs="[
        { label: '漫画', value: 'manga', count },
        { label: '章节', value: 'chapter', count }
      ]"
    />

    <div ref="searchBar" class="ta-search-bar">
      <input
        v-model="keyword"
        class="ta-input"
        :placeholder="tab === 'manga' ? '输入关键字搜索漫画...' : '输入关键字搜索章节...'"
        @keydown.enter="submitSearch" />
      <button class="ta-btn-primary" @click="submitSearch">搜索</button>
    </div>

    <BatchToolbar :batch="batch" :kind="tab" :rows="list" :scope="batchKeyword" :disabled="loading" :refresh="refreshBatch" />
    <div class="touch-dom">
        <div ref="listRef" class="ta-grid" v-if="tab === 'manga'">
          <t-manga-card v-for="item in list" v-batch-item="batch.item(tab, item)" :key="item.mangaId" :item="item" variant="A" @click="go_manga(item)" @contextmenu="openThemeContextMenu($event, 'manga', item)" />
        </div>

        <div ref="listRef" class="ta-chapter-list" v-else>
          <t-chapter-item
            v-for="item in list" v-batch-item="batch.item(tab, item)"
            :key="item.chapterId"
            :item="item"
            variant="A"
            :sub="(item.latest && item.latest.page) ? `上次看到第 ${item.latest.page} 页` : '未读'"
            @click="go_read(item)"
            @contextmenu="openThemeContextMenu($event, 'chapter', item)"
          />
        </div>
      <list-skeleton v-if="loading" />
    </div>

    <media-pager v-if="!loading" :page="page" :page-size="activePageSize || defaultPageSize" :count="count" :page-size-config="pageSizes" @page-change="page_change" />

    <div v-if="searched && !loading && list.length === 0" class="ta-empty">未找到结果</div>
  </div>
</template>

<script lang="ts" setup>
import BatchToolbar from '@/themes/components/batch-toolbar.vue'
import MediaPager from '@/components/media-pager.vue'
import ListSkeleton from '@/components/list-skeleton.vue'
import TMangaCard from '@/themes/components/manga-card.vue'
import TChapterItem from '@/themes/components/chapter-item.vue'
import TTabsSwitcher from '@/themes/components/tabs-switcher.vue'
import { openThemeContextMenu } from '@/themes/context-menu'
import { useThemeSearchPage } from '@/themes/composables/use-theme-search-page'

const {
  tab, keyword, batchKeyword, list, page, count, loading, searched, listRef, searchBar,
  activePageSize, pageSizes, defaultPageSize, batch, submitSearch, page_change,
  refreshBatch, go_manga, go_read,
} = useThemeSearchPage()
</script>

<style scoped>
.ta-page-head { margin-bottom: 2.4rem; }
.ta-page-head h1 { font-size: 2rem; font-weight: 700; margin: 0; }
.ta-search-bar { display: flex; gap: 1rem; margin-bottom: 2.4rem; }
.ta-input { flex: 1; max-width: 48rem; padding: 1rem 1.4rem; font-size: 1.4rem; border: 1px solid #eaeaea; border-radius: 0.8rem; outline: none; background: #fff; }
.ta-btn-primary { padding: 1rem 2rem; font-size: 1.4rem; font-weight: 500; color: #fff; background: #2563eb; border: none; border-radius: 0.8rem; cursor: pointer; }
.ta-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 1.8rem; row-gap: 1.2rem; }
.ta-grid-card { cursor: pointer; transition: transform 0.15s; }
.ta-grid-card:hover { transform: translateY(-0.2rem); }
.ta-grid-cover { aspect-ratio: 3 / 4; border-radius: 1rem; overflow: hidden; margin-bottom: 0.8rem; background: #f3f4f6; box-shadow: 0 0.2rem 0.8rem rgba(0,0,0,0.06); }
.ta-grid-name { font-size: 1.3rem; font-weight: 500; color: #111827; line-height: 1.35; max-height: calc(1.3rem * 1.35 * 2); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;text-overflow: ellipsis; word-break: break-word; overflow-wrap: anywhere; }
.ta-empty { text-align: center; padding: 6rem; color: #9ca3af; }
.ta-chapter-list { display: flex; flex-direction: column; gap: 1rem; margin-bottom: 1.8rem; }
</style>
