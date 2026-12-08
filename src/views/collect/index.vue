<template>
  <div class="search"
    v-list-swipe="{ page, pageSize: activePageSize, total: count, disabled: loading || config.viewType === 'list', pageChange: page_change }">
    <div class="top">
      <tabs v-model="collectStore.collectType" :items="items"></tabs>
    </div>

    <BatchToolbar
      :batch="batch"
      kind="collect"
      :rows="list"
      :scope="collectStore.collectType"
      :disabled="loading"
      :refresh="refreshBatch"
    />
    <div class="middle">
      <div class="touch-dom">
        <!-- 加载骨架屏 -->
        <template v-if="loading">
          <list-skeleton />
        </template>
        <template v-else>
          <div class="manga-list" v-if="collectStore.collectType === 'manga'">
            <div :class="['manga-list-box', {block: config.viewType === 'list'}]">
              <manga v-for="item in list" v-batch-item="batch.item('collect', item)" :key="item.mangaId" :viewType="config.viewType" :mangaInfo="item" @contextmenu.prevent="context_menu(item)" />
            </div>
            <!--分页组件-->
            <media-pager
              ref="pager"
              :page="page"
              :count="count"
              :page-size="activePageSize"
              :page-size-config="browse.mangaListPageSizes"
              @page-change="page_change" />
          </div>

          <div class="chapter-list" v-if="collectStore.collectType === 'chapter'">
            <!--章节列表-->
            <div :class="['chapter-list-box', {block: config.viewType === 'list'}]">
              <chapter
                v-for="item in list" v-batch-item="batch.item('collect', item)"
                :key="item.chapterId"
                :view-type="config.viewType"
                :chapterInfo="item"
                @click="go_browse(item)"
                @contextmenu.prevent="context_menu(item)" />
            </div>
            <!--分页组件-->
            <media-pager
              ref="pager"
              :page="page"
              :count="count"
              :page-size="activePageSize"
              :page-size-config="browse.chapterListPageSizes"
              @page-change="page_change" />
          </div>
        </template>
      </div>
    </div>
  </div>
  <!-- 右侧菜单 -->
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

<script lang="ts">
export default {name: 'collect'};
</script>

<script lang="ts" setup>
import BatchToolbar from '@/themes/components/batch-toolbar.vue'
import { refreshBatchPage, useBatchSelection } from '@/themes/composables/use-batch-selection'
import {computed, watch, onMounted, ref} from 'vue';
import {config, userConfig} from '@/store';
import router from '@/router';
import manga from '@/components/manga.vue';
import chapter from '@/components/chapter.vue';
import mediaPager from '@/components/media-pager.vue';
import collectApi from '@/api/collect';
import tabs from './tabs.vue';
import i18n from '@/i18n';
import listSkeleton from '@/components/list-skeleton.vue';
import queue from '@/store/quque';
import useBrowseStore from '@/store/browse';
import useCollectStore from './collect-store';
import chapterRightSidebar from '../chapter-list/right-sidebar.vue';
import mangaRightSidebar from '../manga-list/right-sidebar.vue';
const browse = useBrowseStore();
const collectStore = useCollectStore();

let loading = ref(false);
const selectedPageSize = computed(() =>
  collectStore.positions[collectStore.collectType].pageSize ||
  (collectStore.collectType === 'manga' ? browse.mangaListPageSize : browse.chapterListPageSize)
);
const orderBy = computed(() => collectStore.collectType === 'manga' ? userConfig.order : userConfig.chapterOrder);
let loadSequence = 0;
const activePageSize = ref(selectedPageSize.value);
const {t} = i18n.global;
const items = ref([
  {
    label: t('collect.manga'),
    value: 'manga',
  },
  {
    label: t('collect.chapter'),
    value: 'chapter',
  },
]);

let page = ref(1);
let count = ref(0);
let list = ref([]);
let mangaInfo = ref({});
let chapterInfo = ref({});
let mangaRightSidebarVisible = ref(false);
let chapterRightSidebarVisible = ref(false);

watch([() => collectStore.collectType, orderBy], () => page_change(1));
onMounted(() => page_change(collectStore.positions[collectStore.collectType].page));

async function page_change(pageParams = 1, pageSize = selectedPageSize.value) {
  if (pageParams < 1) return;

  const sequence = ++loadSequence;
  const kind = collectStore.collectType;
  const order = orderBy.value;
  activePageSize.value = pageSize;
  page.value = pageParams;
  loading.value = true;
  queue.clear();
  list.value = [];

  try {
    let res = await collectApi.get(kind, pageParams, pageSize, order);
    if (sequence !== loadSequence) return;

    const lastPage = Math.max(1, Math.ceil(res.count / pageSize));
    if (pageParams > lastPage) {
      pageParams = lastPage;
      if (res.count) res = await collectApi.get(kind, pageParams, pageSize, order);
      if (sequence !== loadSequence) return;
    }

    page.value = pageParams;
    list.value = res.list;
    count.value = res.count;
    collectStore.positions[kind] = { page: pageParams, pageSize };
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
  if (collectStore.collectType === 'chapter') {
    chapterInfo.value = itemInfo;
    chapterRightSidebarVisible.value = true;
  } else {
    mangaInfo.value = itemInfo;
    mangaRightSidebarVisible.value = true;
  }
}

// 章节方法
async function go_browse(item: any) {
  browse.page = 1;
  router.push({
    name: item.browseType,
    query: {
      mediaId: item.mediaId,
      mangaId: item.mangaId,
      chapterId: item.chapterId,
    },
  });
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
