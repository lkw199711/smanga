<template>
  <div class="td-search"
    v-list-swipe="{ page, pageSize: activePageSize || defaultPageSize, total: count, disabled: loading || !batchKeyword || keyword.trim() !== batchKeyword, pageChange: page_change }">
    <h2 class="td-page-title">搜索</h2>
    <t-tabs-switcher v-model="tab" variant="D" :tabs="[{label:'漫画',value:'manga',count},{label:'章节',value:'chapter',count}]" />

    <div ref="searchBar" class="td-search-bar">
      <input
        class="td-search-box"
        v-model="keyword"
        :placeholder="tab === 'manga' ? '输入关键词搜索漫画...' : '输入关键词搜索章节...'"
        @keyup.enter="submitSearch" />
      <button class="td-btn" @click="submitSearch">搜索</button>
    </div>

    <BatchToolbar :batch="batch" :kind="tab" :rows="list" :scope="batchKeyword" :disabled="loading" :refresh="refreshBatch" />
    <div class="touch-dom">
        <div ref="listRef" class="td-card-grid" v-if="tab === 'manga'">
          <t-manga-card v-for="item in list" v-batch-item="batch.item(tab, item)" :key="item.mangaId" :item="item" variant="D" @click="go_manga(item)" @contextmenu="openThemeContextMenu($event, 'manga', item)" />
        </div>

        <div ref="listRef" class="td-chapter-list" v-if="tab === 'chapter'">
          <t-chapter-item
            v-for="item in list" v-batch-item="batch.item(tab, item)"
            :key="item.chapterId"
            :item="item"
            variant="D"
            :sub="(item.latest && item.latest.page) ? `上次看到第 ${item.latest.page} 页` : '未读'"
            @click="go_read(item)"
            @contextmenu="openThemeContextMenu($event, 'chapter', item)"
          />
        </div>
      <list-skeleton v-if="loading" />
    </div>

    <media-pager v-if="!loading" :page="page" :page-size="activePageSize || defaultPageSize" :count="count" :page-size-config="pageSizes" @page-change="page_change" />

    <p class="td-empty" v-if="searched && !loading && !list.length">未找到结果</p>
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
.td-search { max-width: 120rem; margin: 0 auto; }
.td-page-title { font-size: 2rem; font-weight: 700; color: var(--fg); margin-bottom: 2rem; }
.td-search-bar { display: flex; gap: 1rem; margin-bottom: 1.8rem; }
.td-search-box { width: 100%; max-width: 40rem; height: 4rem; padding: 0 1.6rem; border-radius: 2rem; border: 1px solid var(--border); background: var(--bg2); color: var(--fg); font-size: 1.4rem; outline: none; transition: border-color .2s; }
.td-search-box:focus { border-color: var(--accent); }
.td-btn { padding: 1rem 1.8rem; border-radius: 2rem; border: 1px solid var(--border); background: var(--bg2); color: var(--fg); cursor: pointer; transition: all .15s; }
.td-btn:hover { border-color: var(--accent); }
.td-card-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 1.6rem; }
.td-card { background: var(--bg2); border-radius: 1rem; overflow: hidden; cursor: pointer; border: 1px solid var(--border); transition: all .2s; }
.td-card:hover { transform: translateY(-0.2rem); }
.td-card-cover { aspect-ratio: 3/4; overflow: hidden; background: var(--bg); }
.td-card-title { padding: 0.8rem 1rem; font-size: 1.3rem; font-weight: 500; color: var(--fg); line-height: 1.35; max-height: calc(1.3rem * 1.35 * 2); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; text-overflow: ellipsis; word-break: break-word; overflow-wrap: anywhere; }
.td-chapter-list { display: flex; flex-direction: column; gap: 1rem; margin: 0 0 1.8rem; }
.td-empty { text-align: center; color: var(--fg2); margin-top: 4rem; }
</style>
