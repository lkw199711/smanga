<template>
  <div class="search">
    <div class="top">
      <el-input
        class="search-input"
        v-model="searchStore.searchText"
        clearable
        @clear="clear"
        @keyup.enter="submitSearch">
        <template #append>
          <el-select v-model="searchStore.searchType" placeholder="Select" class="search-select">
            <el-option :label="$t('search.manga')" value="manga" />
            <el-option :label="$t('search.chapter')" value="chapter" />
          </el-select>
        </template>
        <template #prepend>
          <el-button
            :icon="Search"
            @click="submitSearch" />
        </template>
      </el-input>
      <el-button
        class="search-btn"
        type="primary"
        v-if="config.screenType !== 'small'"
        @click="submitSearch">
        全局搜索
      </el-button>
    </div>

    <BatchToolbar
      :batch="batch"
      :kind="searchStore.searchType === 'chapter' ? 'chapter' : 'manga'"
      :rows="list"
      :scope="batchKeyword"
      :disabled="loading"
      :refresh="refreshBatch"
    />
    <div class="middle">
      <!-- 加载骨架屏 -->
      <template v-if="loading">
        <list-skeleton />
      </template>
      <template v-else>
        <div class="manga-list" v-if="searchStore.searchType === 'manga'">
          <div ref="mangaTouchSurface" class="touch-dom">
            <div :class="['manga-list-box', {block: config.viewType === 'list'}]">
              <manga v-for="item in list" v-batch-item="batch.item('manga', item)" :key="item.mangaId" :viewType="config.viewType" :mangaInfo="item" @contextmenu.prevent="context_menu(item)" />
            </div>
          </div>

          <!-- 分页组件 -->
          <media-pager ref="pager" :page="page" :page-size="batchPageSize" :count="count" :page-size-config="pageSizes" @page-change="page_change" />
        </div>

        <div class="chapter-list" v-if="searchStore.searchType === 'chapter'">
          <!-- 章节列表 -->
          <div :class="['chapter-list-box', {block: config.viewType === 'list'}]">
            <chapter
              v-for="item in list" v-batch-item="batch.item('chapter', item)"
              :key="item.chapterId"
              :view-type="config.viewType"
              :chapterInfo="item"
              @click="go_browse(item)"
              @contextmenu.prevent="context_menu(item)" />
          </div>

          <!-- 分页组件 -->
          <media-pager ref="pager" :page="page" :page-size="batchPageSize" :count="count" :page-size-config="pageSizes" @page-change="page_change" />
        </div>

        <chapter-right-sidebar
          :chapter-info="chapterInfo"
          v-model:rightSidebarVisible="chapterRightSidebarVisible"
          @reload="page_change"
          @close="
            () => {
              chapterRightSidebarVisible = false;
            }
          " />
		  
        <manga-right-sidebar
          :manga-info="mangaInfo"
          v-model:rightSidebarVisible="mangaRightSidebarVisible"
          @reload="page_change"
          @close="
            () => {
              mangaRightSidebarVisible = false;
            }
          " />
      </template>
    </div>
  </div>
</template>

<script lang="ts">
export default {name: 'search'};
</script>

<script lang="ts" setup name="search">
import BatchToolbar from '@/themes/components/batch-toolbar.vue'
import { refreshBatchPage, useBatchSelection } from '@/themes/composables/use-batch-selection'
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {Search} from '@element-plus/icons-vue';
import {ElMessage} from 'element-plus';
import {config, userConfig} from '@/store';
import searchApi from '@/api/search';
import {useRouter} from 'vue-router';
import manga from '@/components/manga.vue';
import chapter from '@/components/chapter.vue';
import mediaPager from '@/components/media-pager.vue';
import {mangaPageSize, chapterPageSize} from '@/store/page-size';
import listSkeleton from '@/components/list-skeleton.vue';
import queue from '@/store/quque';
import useBrowseStore from '@/store/browse';
import useSearchStore from '@/store/search';
import {mangaType} from '@/type/manga';
import {chapterType} from '@/type/chapter';
import chapterRightSidebar from '../chapter-list/right-sidebar.vue';
import mangaRightSidebar from '../manga-list/right-sidebar.vue';
const browse = useBrowseStore();
const router = useRouter();
const searchStore = useSearchStore();

const loading = ref(false);
const batchKeyword = ref('');
const mangaTouchSurface = ref<HTMLDivElement | null>(null);
const pageSizes = computed(() =>
  (searchStore.searchType === 'manga' ? mangaPageSize : chapterPageSize)[config.screenType]
);
const defaultPageSize = computed(() => pageSizes.value[0]);
const savedPosition = computed(() => {
  const type = searchStore.searchType;
  const previous = searchStore.lastQuery[type];
  return previous.text === searchStore.searchText.trim() && previous.orderBy === browse.orderBy
    ? searchStore.positions[type]
    : undefined;
});
const page = ref(savedPosition.value?.page || 1);
const batchPageSize = ref(savedPosition.value?.pageSize || defaultPageSize.value);
const count = ref(0);
let loadSequence = 0;
type listType =
  & mangaType
  & chapterType
  & {
      blob: string;
    };
let list = ref<listType[]>([]);
let mangaInfo = ref({});
let chapterInfo = ref({});
let mangaRightSidebarVisible = ref(false);
let chapterRightSidebarVisible = ref(false);

watch(
  [() => searchStore.searchType, () => userConfig.order, () => searchStore.submission],
  () => {
    searchStore.resetSearch(searchStore.searchType);
    if (searchStore.searchText.trim()) void page_change(1, defaultPageSize.value);
    else clear();
  }
);
onMounted(() => {
  if (searchStore.searchText.trim()) void page_change(page.value, batchPageSize.value);
});
onBeforeUnmount(() => { loadSequence++; });

watch(mangaTouchSurface, (surface, _previous, onCleanup) => {
  if (!surface) return;
  const listeners = new AbortController();
  onCleanup(() => listeners.abort());

  let startX: number | undefined;
  let startY = 0;
  const resetSwipe = () => {
    startX = undefined;
    surface.style.left = '0';
  };

  surface.addEventListener('touchstart', event => {
    resetSwipe();
    if (event.touches.length !== 1 || config.viewType === 'list' || !batchKeyword.value ||
      searchStore.searchText.trim() !== batchKeyword.value) return;
    startX = event.touches[0].pageX;
    startY = event.touches[0].pageY;
  }, { signal: listeners.signal });
  surface.addEventListener('touchmove', event => {
    if (startX === undefined || event.touches.length !== 1) return;
    const touch = event.touches[0];
    const offset = touch.pageX - startX;
    if (Math.abs(offset) <= Math.abs(touch.pageY - startY)) return;
    surface.style.left = offset + 'px';
    if (event.cancelable) event.preventDefault();
  }, { passive: false, signal: listeners.signal });
  surface.addEventListener('touchend', event => {
    const touch = event.changedTouches[0];
    const offset = startX === undefined || !touch ? 0 : touch.pageX - startX;
    resetSwipe();
    if (!touch || Math.abs(offset) < 100 || Math.abs(offset) <= Math.abs(touch.pageY - startY)) return;
    const nextPage = page.value + (offset < 0 ? 1 : -1);
    if (nextPage >= 1 && nextPage <= Math.ceil(count.value / batchPageSize.value)) void page_change(nextPage);
  }, { signal: listeners.signal });
  surface.addEventListener('touchcancel', resetSwipe, { signal: listeners.signal });
}, { flush: 'post' });

function clear() {
  loadSequence++;
  searchStore.resetSearch(searchStore.searchType);
  page.value = 1;
  batchPageSize.value = defaultPageSize.value;
  count.value = 0;
  loading.value = false;
  batchKeyword.value = '';
  list.value = [];
}

function submitSearch() {
  if (!searchStore.searchText.trim()) {
    clear();
    ElMessage.warning('请输入搜索关键词！');
    return;
  }
  searchStore.resetSearch(searchStore.searchType);
  void page_change(1, batchPageSize.value);
}

async function page_change(pageParams = 1, pageSize = batchPageSize.value) {
  const text = searchStore.searchText.trim();
  if (!text) {
    clear();
    return;
  }
  const sequence = ++loadSequence;
  const type = searchStore.searchType;
  const order = browse.orderBy;
  batchKeyword.value = text;
  batchPageSize.value = pageSize;
  page.value = pageParams;
  searchStore.lastQuery[type] = { text, orderBy: order };
  searchStore.positions[type] = { page: pageParams, pageSize };
  loading.value = true;
  queue.clear();
  list.value = [];
  try {
    let res = await searchApi.get(text, type, pageParams, pageSize, order);
    if (sequence !== loadSequence) return;
    const lastPage = Math.max(1, Math.ceil(res.count / pageSize));
    if (pageParams > lastPage) {
      pageParams = lastPage;
      if (res.count) res = await searchApi.get(text, type, pageParams, pageSize, order);
      if (sequence !== loadSequence) return;
    }
    page.value = pageParams;
    searchStore.positions[type] = { page: pageParams, pageSize };
    list.value = res.list;
    count.value = res.count;
  } catch {
    if (sequence === loadSequence) count.value = 0;
  } finally {
    if (sequence === loadSequence) loading.value = false;
  }
}

/**
 * 打开右侧菜单
 */
function context_menu(itemInfo: any) {
  if (searchStore.searchType === 'chapter') {
    chapterInfo.value = itemInfo;
    chapterRightSidebarVisible.value = true;
  } else {
    mangaInfo.value = itemInfo;
    mangaRightSidebarVisible.value = true;
  }
}

// 章节方法
async function go_browse(chapter: any) {
  browse.page = 1;

  router.push({
    name: chapter.browseType,
    query: {
      mediaId: chapter.chapterType === 'pdf' ? 'pdfView' : chapter.mediaId,
      mangaId: chapter.mangaId,
      chapterId: chapter.chapterId,
      chapterPath: chapter.chapterPath,
    },
  });
}

const batch = useBatchSelection()

function refreshBatch() {
  return refreshBatchPage(
    (p) => page_change(p, batchPageSize.value),
    page.value,
    () => Math.ceil(count.value / batchPageSize.value),
  )
}
</script>

<style lang="less" scoped>
.search-input {
  // width: 20rem;
}

.search-btn {
  margin-left: 2rem;
}

.search-select {
  width: 8rem;
}

.top {
  display: flex;
  margin: 3rem 10rem 0rem;
}

@media only screen and (min-width: 1200px) {
  .top {
    margin: 3rem 10rem 0;
  }
}

@media only screen and (max-width: 1199px) and (min-width: 768px) {
  .top {
    margin: 2rem 6rem 0;
  }
}

@media only screen and (max-width: 767px) {
  .top {
    margin: 1rem 0 0;
  }
}
</style>

<style src="@/style/manga-list.less" scoped lang="less"></style>
<style src="@/style/chapter-list.less" scoped lang="less"></style>
