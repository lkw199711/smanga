<template>
	<div class="manga-list">
		<!-- 漫画列表 -->
		<BatchToolbar
		  :batch="batch"
		  kind="manga"
		  :rows="continuous ? feed?.rows ?? [] : list"
		  :scope="JSON.stringify([route.query.mediaId, route.query.parentPath, route.query.byParentPath, continuous])"
		  :disabled="continuous ? feed?.loading ?? true : loading"
		  :refresh="refreshBatch"
		/>
		<div class="touch-dom">
			<MangaInfiniteList v-if="continuous" ref="feed" :media-id="mediaId" :order="browse.orderBy"
				:parent-path="route.query.byParentPath ? String(route.query.parentPath) : undefined">
				<template #default="{ rows }">
					<div class="manga-list-box">
						<manga v-for="item in rows" v-batch-item="batch.item('manga', item)" :key="item.mangaId"
							viewType="block" :mangaInfo="item" @contextmenu.prevent="context_menu(item)" />
					</div>
				</template>
				<template #empty><p class="manga-feed-empty">暂无漫画</p></template>
			</MangaInfiniteList>
			<!-- 加载骨架屏 -->
			<template v-else-if="loading">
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
		<media-pager v-if="!continuous" ref="pager" :page="page" :page-size="browse.mangaListPageSize" :count="count"
			:page-size-config="browse.mangaListPageSizes" @page-change="page_change" />

		<!--功能菜单-->
		<rightSidebar :mangaInfo="mangaInfo" v-model:rightSidebarVisible="rightSidebarVisible" @reload="refreshMangaList" />
	</div>
</template>

<script lang="ts">
export default { name: 'manga-list' };
</script>

<script lang="ts" setup>
import BatchToolbar from '@/themes/components/batch-toolbar.vue'
import { refreshBatchPage, useBatchSelection } from '@/themes/composables/use-batch-selection'
import MangaInfiniteList from '@/themes/components/manga-infinite-list.vue';
import { preferencesStore } from '@/store/preferences';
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
const continuous = computed(() => preferencesStore.mangaListLayout === 'infinite');
const feed = ref<InstanceType<typeof MangaInfiniteList> | null>(null);
let pageLoadSequence = 0;

let page = ref(1);
let count = ref(-1);
let list = ref<mangaType[]>([]);
let mangaInfo = ref<mangaType>();
let rightSidebarVisible = ref(false);
let loading = ref(false);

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
	touch_page_change();
});

watch(continuous, (enabled) => {
	if (enabled) pageLoadSequence++;
	else reload();
});

function touch_page_change() {

	const listDom = document.querySelector('.touch-dom');
	if (listDom === null) return;

	// 获取手指初始坐标和盒子的原来位置
	var startX = 0;
	// 获取盒子原来的位置
	var x = 0;
	var moveX = 0;

	listDom.addEventListener('touchstart', function (this: HTMLDivElement, e: any) {
		if (continuous.value || config.viewType === 'list') return;
		// 得到初始的手指坐标
		startX = e.targetTouches[0].pageX;
		// 获取盒子坐标
		x = this.offsetLeft;
	}, { passive: true })

	listDom.addEventListener('touchmove', function (this: HTMLDivElement, e: any) {
		if (continuous.value || config.viewType === 'list') return;
		// 手指的移动距离= 手指移动之后的坐标 - 手指初始的坐标
		moveX = e.targetTouches[0].pageX - startX;
		// 移动盒子，盒子原来的位置+手指移动的距离
		this.style.left = x + moveX + 'px';
		// 阻止屏幕滚动行为
		e.preventDefault();
	}, { passive: true })

	listDom.addEventListener('touchend', function (this: HTMLDivElement, e) {
		if (continuous.value || config.viewType === 'list') return;
		this.style.left = '0';

		// 向左滑动,向右翻页
		if (moveX < -100 && page.value < count.value) {
			page_change(page.value + 1, browse.mangaListPageSize);
		}

		// 向右滑动,向左翻页
		if (moveX > 100 && page.value > 1) {
			page_change(page.value - 1, browse.mangaListPageSize);
		}


		moveX = 0;
	}, { passive: true })
}

/**
 * 跳页
 * @param page
 * @param pageSize
 */
async function page_change(
	pageParams = 1,
	pageSize: number = browse.mangaListPageSize
) {
	if (continuous.value) return;
	const byParentPath = route.query.byParentPath;
	const parentPath = route.query.parentPath;

	if (pageParams !== 1 && count.value !== -1 && pageParams > Math.ceil(count.value / pageSize)) return;
	if (pageParams < 1) return;
	const sequence = ++pageLoadSequence;

	// 获取页码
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

	if (sequence !== pageLoadSequence) return;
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

function refreshMangaList(pageParams?: number, pageSize?: number) {
	if (continuous.value) return feed.value?.refresh();
	return page_change(pageParams, pageSize);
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
  if (continuous.value) return feed.value?.refresh()
  return refreshBatchPage(
    (p) => page_change(p, browse.mangaListPageSize),
    page.value,
    () => Math.ceil(count.value / browse.mangaListPageSize),
  )
}
</script>

<style src="@/style/manga-list.less" scoped lang="less"></style>

<style scoped>
.manga-feed-empty {
	padding-block: 4rem;
	text-align: center;
}
</style>
