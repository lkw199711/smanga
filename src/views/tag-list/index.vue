<template>
    <div class="tag-list">
        <div class="top">
            <el-check-tag v-for="tagItem in tagList" class="check-tag" :color="tagItem.tagColor"
                :checked="tagItem.checked" :key="tagItem.tagId" :style="tagStyle(tagItem.checked, tagItem.tagColor)"
                @change="(status: boolean) => { onChange(tagItem, status) }" effect="dark" size="large">
                {{ tagItem.tagName }}
            </el-check-tag>
        </div>

        <div class="middle">

        </div>

        <div class="bottom">

        </div>
    </div>

    <BatchToolbar :batch="batch" kind="manga" :rows="mangaList" :scope="tagIds" :disabled="loading" :refresh="refreshBatch" />
    <div class="manga-list"
        v-list-swipe="{ page, pageSize: activePageSize, total: count, disabled: loading || !tagIds || config.viewType === 'list', pageChange: page_change }">
        <div :class="['manga-list-box', { block: config.viewType === 'list' }]">
            <manga v-for="mangaItem in mangaList" v-batch-item="batch.item('manga', mangaItem)" :key="mangaItem.mangaId" :viewType="config.viewType"
                :mangaInfo="mangaItem" @contextmenu.prevent="context_menu(mangaItem)" />
        </div>
    </div>

    <!--分页组件-->
    <media-pager v-if="tagIds && !loading && count > 0" ref="pager" :page="page" :page-size="activePageSize" :count="count"
        :page-size-config="browse.mangaListPageSizes" @page-change="page_change" />

    <!--功能菜单-->
    <rightSidebar :mangaInfo="mangaInfo" v-model:rightSidebarVisible="rightSidebarVisible" @reload="page_change" />
</template>

<script lang="ts" setup>
import BatchToolbar from '@/themes/components/batch-toolbar.vue'
import { refreshBatchPage, useBatchSelection } from '@/themes/composables/use-batch-selection'
import { onMounted, ref, computed, watch } from 'vue';
import { config, userConfig } from '@/store';
import tagApi, { tagItemType } from '@/api/tag';
import mangaApi from '@/api/manga';
import manga from '@/components/manga.vue';
import mediaPager from '@/components/media-pager.vue';
import { mangaType } from '@/type/manga';
import useBrowseStore from '@/store/browse';
import rightSidebar from '@/views/manga-list/right-sidebar.vue';
const browse = useBrowseStore();

let mangaInfo = ref<mangaType>();
let rightSidebarVisible = ref(false);

const page = ref(1);
const activePageSize = ref(browse.mangaListPageSize);
const loading = ref(false);
let loadSequence = 0;
// 漫画列表
let mangaList = ref<mangaType[]>([]);
const count = ref(0);
// 标签列表
const tagList = ref<tagItemType[]>([]);
// 标签id拼接
const tagIds = computed<string>(() => {
    const str = tagList.value
        .filter(i => i.checked)
        .map(i => i.tagId).join(',');
    return str;
});

/**
 * @description: 根据标签是否被选择,改变其样式
 * @param {*} computed
 * @return {*}
 */
const tagStyle = computed(() => {

    return function (checked: boolean, color: string) {
        const style = {
            backgroundColor: color,
            color: '#ffffff'
        }

        return checked ? style : {};
    }
})

/**
 * 打开右侧菜单
 */
function context_menu(mangaItem: mangaType) {
    mangaInfo.value = mangaItem;
    rightSidebarVisible.value = true;
}

// 切换排序规则时 重新加载列表
watch(
    () => userConfig.order,
    () => {
        page_change(1, activePageSize.value);
    }
);

async function onChange(tagItem: tagItemType, status: boolean) {
    tagItem.checked = status;
    await page_change(1, activePageSize.value);
}

onMounted(() => {
    tagApi.get_nopage().then((list: tagItemType[]) => {
        tagList.value = list;
    }).catch(() => {
        tagList.value = [];
    });
})

/**
 * 跳页
 * @param page
 * @param pageSize
 */
async function page_change(pageC = 1, pageSize = activePageSize.value) {
    const sequence = ++loadSequence;
    const ids = tagIds.value;
    page.value = pageC;
    activePageSize.value = pageSize;
    mangaList.value = [];
    count.value = 0;
    loading.value = Boolean(ids);
    if (!ids) return;

    try {
        const res = await mangaApi.get_by_tags(ids, pageC, pageSize, userConfig.order);
        if (sequence !== loadSequence) return;
        mangaList.value = res.list;
        count.value = res.count;
        browse.mangaListPage = pageC;
        browse.mangaListPageSizeCache = pageSize;
    } catch {
        // Keep the new selection empty if its request fails.
    } finally {
        if (sequence === loadSequence) loading.value = false;
    }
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
.check-tag {
    cursor: pointer;
}

@media only screen and (min-width: 1200px) {
    .tag-list {
        width: 120rem;
        margin: 3rem auto;
    }
}

@media only screen and (max-width: 1199px) and (min-width: 768px) {
    .tag-list {
        width: 91rem;
        margin: 2rem auto;
    }
}

@media only screen and (max-width: 767px) {
    .tag-list {
        width: 91rem;
        margin: 1rem auto;
    }
}
</style>

<style src="@/style/manga-list.less" scoped lang="less"></style>