<template>
    <div class="tag-list">
        <div class="top">
            <el-check-tag v-for="tagItem in tagList" class="check-tag" :color="tagItem.tagColor"
                :checked="tagItem.checked" :key="tagItem.tagId" :style="tagStyle(tagItem.checked, tagItem.tagColor)"
                @change="(status: boolean) => onChange(tagItem.tagId, status)" effect="dark" size="large">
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
import { onBeforeUnmount, onMounted, ref, computed, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { config, userConfig } from '@/store';
import tagApi, { type TagListItem } from '@/api/tag';
import mangaApi from '@/api/manga';
import manga from '@/components/manga.vue';
import mediaPager from '@/components/media-pager.vue';
import { mangaType } from '@/type/manga';
import useBrowseStore from '@/store/browse';
import useTagListStore from './tag-store';
import rightSidebar from '@/views/manga-list/right-sidebar.vue';
const browse = useBrowseStore();
const tagState = useTagListStore();
const { page, selectedTagIds } = storeToRefs(tagState);

let mangaInfo = ref<mangaType>();
let rightSidebarVisible = ref(false);

const activePageSize = computed(() => tagState.pageSize || browse.mangaListPageSize);
const loading = ref(false);
let loadSequence = 0;
let active = true;
let tagsReady = false;
// 漫画列表
let mangaList = ref<mangaType[]>([]);
const count = ref(0);
// 标签列表
const tags = ref<TagListItem[]>([]);
const tagList = computed(() => tags.value.map(tag => ({
    ...tag,
    checked: selectedTagIds.value.includes(tag.tagId),
})));
const tagIds = computed(() => selectedTagIds.value.join(','));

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
        if (tagsReady) void page_change(1);
    }
);

function onChange(tagId: number, checked: boolean) {
    if (selectedTagIds.value.includes(tagId) === checked) return;
    selectedTagIds.value = checked
        ? [...selectedTagIds.value, tagId]
        : selectedTagIds.value.filter(id => id !== tagId);
    void page_change(1);
}

onMounted(async () => {
    try {
        const list = await tagApi.get_nopage();
        if (!active) return;
        if (Array.isArray(list)) {
            tags.value = list;
            const available = new Set(tags.value.map(tag => tag.tagId));
            selectedTagIds.value = selectedTagIds.value.filter(id => available.has(id));
        }
    } catch {
        // A failed tag request does not invalidate the saved selection.
    }
    if (!active) return;
    tagsReady = true;
    if (tagIds.value) void page_change(page.value);
    else page.value = 1;
});

onBeforeUnmount(() => {
    active = false;
    loadSequence++;
});

/**
 * 跳页
 * @param page
 * @param pageSize
 */
async function page_change(pageC = 1, pageSize = activePageSize.value) {
    const sequence = ++loadSequence;
    const ids = tagIds.value;
    page.value = pageC;
    tagState.pageSize = pageSize;
    mangaList.value = [];
    count.value = 0;
    loading.value = Boolean(ids);
    if (!ids) return;

    try {
        const order = userConfig.order;
        let res = await mangaApi.get_by_tags(ids, pageC, pageSize, order);
        if (sequence !== loadSequence) return;
        const lastPage = Math.max(1, Math.ceil(res.count / pageSize));
        if (pageC > lastPage) {
            pageC = lastPage;
            if (res.count) res = await mangaApi.get_by_tags(ids, pageC, pageSize, order);
        }
        if (sequence !== loadSequence) return;
        page.value = pageC;
        mangaList.value = res.list;
        count.value = res.count;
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
