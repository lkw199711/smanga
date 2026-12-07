<template>
  <div class="chapter-list"
    v-list-swipe="{ page, pageSize: activePageSize, total: count, disabled: loading || config.viewType === 'list', pageChange: page_change }">
    <!-- 章节列表 -->
    <BatchToolbar
      :batch="batch"
      kind="chapter"
      :rows="list"
      :scope="JSON.stringify([route.query.mangaId, route.query.mediaId])"
      :disabled="loading"
      :owner-manga-id="Number(route.query.mangaId) || 0"
      :refresh="refreshBatch"
    />
    <div class="touch-dom">
      <!-- 加载骨架屏 -->
      <template v-if="loading">
        <list-skeleton />
      </template>
      <template v-else>
        <div :class="['chapter-list-box', {block: config.viewType === 'list'}]">
          <chapter
            v-for="(i, k) in list" v-batch-item="batch.item('chapter', i)"
            :key="i.chapterId"
            :view-type="config.viewType"
            :chapterInfo="i"
            @click="go_browse(i)"
            @contextmenu.prevent="context_menu(i, k)" />
        </div>
      </template>
    </div>

    <!--分页组件-->
    <media-pager
      ref="pager"
      :page="page"
      :page-size="activePageSize"
      :count="count"
      :page-size-config="browse.chapterListPageSizes"
      @page-change="page_change" />

    <!--功能菜单-->
    <right-sidebar v-model:rightSidebarVisible="rightSidebarVisible" :chapterInfo="chapterInfo" @reload="page_change" />
  </div>
</template>

<script lang="ts">
export default {name: 'chapter-list'};
</script>
<script lang="ts" setup>
import BatchToolbar from '@/themes/components/batch-toolbar.vue'
import { refreshBatchPage, useBatchSelection } from '@/themes/composables/use-batch-selection'
import {watch, onMounted, ref} from 'vue';
import {useRoute, useRouter} from 'vue-router';
import chapterApi from '@/api/chapter';
import {config, userConfig} from '@/store';
import chapter from '@/components/chapter.vue';
import mediaPager from '@/components/media-pager.vue';
import listSkeleton from '@/components/list-skeleton.vue';
import rightSidebar from './right-sidebar.vue';
import queue from '@/store/quque';
import useBrowseStore from '@/store/browse';
import { chapterInit, chapterType } from '@/type/chapter';
const browse = useBrowseStore();

const route = useRoute();
const router = useRouter();

let page = ref(1);
let count = ref(-1);
let list = ref([]);
let chapterInfo = ref<chapterType>(chapterInit);
let loading = ref(false);
const activePageSize = ref(browse.chapterListPageSize);
let rightSidebarVisible = ref(false);

let mangaId = route.query.mangaId;
let mediaId = route.query.mediaId;

// 监听路由变化
watch(
  () => route.query.mangaId,
  (newVal, oldVal) => {
    if (newVal && newVal !== oldVal) {
      mangaId = newVal;
      load();
    }
  }
);

watch(
  () => route.query.mediaId,
  (newVal, oldVal) => {
    if (newVal && newVal !== oldVal) {
      mediaId = newVal;
      load();
    }
  }
);

// 切换排序规则时 重新加载列表
watch(
  () => userConfig.chapterOrder,
  () => {
    page_change();
  }
);

watch(
  () => userConfig.order,
  () => {
    page_change();
  }
);

onMounted(() => {
  load();
});

function go_browse(chapter: any) {
  if (chapter?.latest) {
    browse.page = chapter.latest.page;
    localStorage.setItem('pageJump', chapter.latest.page);
  } else {
    browse.page = 1;
  }

  const browsePageRoute = {
    name: chapter.browseType,
    query: {
      mediaId: chapter.chapterType === 'pdf' ? 'pdfView' : chapter.mediaId,
      mangaId: chapter.mangaId,
      chapterId: chapter.chapterId,
      chapterPath: chapter.chapterPath,
    },
  };

  if (userConfig.openNewTab) {
    const newUrl = router.resolve(browsePageRoute);
    window.open(newUrl.href, '_blank');
  } else {
    router.push(browsePageRoute);
  }
}
/**
 * 打开右侧菜单
 */
function context_menu(info: any, key: number) {
  chapterInfo.value = info;
  rightSidebarVisible.value = true;
}

/**
 * 跳页
 * @param page
 * @param pageSize
 */
async function page_change(pageParams = 1, pageSize: number = browse.chapterListPageSize) {
  if (pageParams !== 1 && count.value !== -1 && pageParams > Math.ceil(count.value / pageSize)) return;
  if (pageParams < 1) return;

  // 获取页码
  activePageSize.value = pageSize;
  page.value = pageParams;
  // 加载骨架屏
  loading.value = true;
  // 取消封面加载任务
  queue.mangaQueue.clear();
  // 清空数据 避免缓存
  list.value = [];
  let res = await chapterApi.get({
    mangaId: mangaId ? Number(mangaId) : 0,
    mediaId: mediaId ? Number(mediaId) : 0,
    page: page.value,
    pageSize,
    order: browse.orderBy,
  });

  list.value = res.list;
  count.value = res.count;

  // 结束加载
  loading.value = false;

  // 缓存页码信息
  browse.chapterListPage = page.value;
  browse.chapterListPageSizeCache = pageSize;
}

function load() {
  list.value = [];
  page_change(browse.chapterListPage, browse.chapterListPageSize);
}

const batch = useBatchSelection()

function refreshBatch() {
  return refreshBatchPage(
    (p) => page_change(p, activePageSize.value),
    page.value,
    () => Math.ceil(count.value / activePageSize.value),
  )
}
</script>

<style src="@/style/chapter-list.less" scoped lang="less"></style>
