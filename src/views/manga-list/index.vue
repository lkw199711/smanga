<template>
	<div class="manga-list"
		v-list-swipe="{ page, pageSize: activePageSize, total: count, disabled: loading || config.viewType === 'list', pageChange: page_change }">
		<!-- 漫画列表 -->
		<BatchToolbar
		  :batch="batch"
		  kind="manga"
		  :rows="list"
		  :scope="JSON.stringify([route.query.mediaId, route.query.parentPath, route.query.byParentPath])"
		  :disabled="loading"
		  :refresh="refreshBatch"
		/>
		<div class="touch-dom">
			<!-- 加载骨架屏 -->
			<template v-if="loading">
				<list-skeleton />
			</template>

			<template v-else>
				<div :class="['manga-list-box', { block: config.viewType === 'list' }]">
					<manga v-for="item in list" v-batch-item="batch.item('manga', item)" :key="item.mangaId" :viewType="config.viewType" :mangaInfo="item"
						@contextmenu.prevent="context_menu(item)" />
				</div>
			</template>
		</div>

		<!--分页组件-->
		<media-pager ref="pager" :page="page" :page-size="activePageSize" :count="count"
			:page-size-config="browse.mangaListPageSizes" @page-change="page_change" />

		<!--功能菜单-->
		<rightSidebar :mangaInfo="mangaInfo" v-model:rightSidebarVisible="rightSidebarVisible" @reload="page_change" />
	</div>
</template>

<script lang="ts">
export default { name: 'manga-list' };
</script>

<script lang="ts" setup>
import BatchToolbar from '@/themes/components/batch-toolbar.vue'
import { refreshBatchPage, useBatchSelection } from '@/themes/composables/use-batch-selection'
import {
	computed,
	watch,
	onMounted,
	ref,
} from 'vue';
import { useRoute } from 'vue-router';
import mangaApi from '@/api/manga';
import { config, userConfig } from '@/store';
import manga from '@/components/manga.vue';
import mediaPager from '@/components/media-pager.vue';
import listSkeleton from '@/components/list-skeleton.vue';
import rightSidebar from './right-sidebar.vue';
import { mangaType } from '@/type/manga';
import queue from '@/store/quque';
import useBrowseStore from '@/store/browse';
const browse = useBrowseStore();
const route = useRoute();

let page = ref(1);
let count = ref(-1);
let list = ref<mangaType[]>([]);
let mangaInfo = ref<mangaType>();
let rightSidebarVisible = ref(false);
let loading = ref(false);
const activePageSize = ref(browse.mangaListPageSize);

const mediaId = ref<number>(Number(route.query.mediaId));

// mediaId 监听
watch(() => route.query.mediaId, (newVal, oldVal) => {
	if (newVal !== oldVal) {
		mediaId.value = Number(newVal);
		reload();
	}
})

// 切换排序规则时 重新加载列表
watch(
	() => userConfig.order,
	() => {
		page_change();
	}
);

onMounted(() => {
	reload();
});

/**
 * 跳页
 * @param page
 * @param pageSize
 */
async function page_change(
	pageParams = 1,
	pageSize: number = browse.mangaListPageSize
) {
	const byParentPath = route.query.byParentPath;
	const parentPath = route.query.parentPath;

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

	let res = null;
	if (byParentPath) {
		res = await mangaApi.get_by_parent_path(String(parentPath), page.value, pageSize, browse.orderBy);
	} else {
		res = await mangaApi.get(mediaId.value, page.value, pageSize, browse.orderBy);
	}

	list.value = res.list;
	count.value = res.count;

	// 结束加载
	loading.value = false;

	// 缓存页码信息
	browse.mangaListPage = page.value;
	browse.mangaListPageSizeCache = pageSize;
}

function reload() {
	list.value = [];
	page_change(browse.mangaListPage, browse.mangaListPageSize);
}

/**
 * 打开右侧菜单
 */
function context_menu(mangaInfoProps: mangaType) {
	mangaInfo.value = mangaInfoProps;
	rightSidebarVisible.value = true;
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

<style src="@/style/manga-list.less" scoped lang="less"></style>
