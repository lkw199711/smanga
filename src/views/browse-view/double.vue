<template>
  <div class="double-page">
    <!-- 目录列表 -->
    <chapter-list-menu @before="before_chapter" @next_chapter="next_chapter" @change_chapter="change_chapter" />

    <!-- 功能菜单 -->
    <right-sidebar :direction="directionDesc" @direction="switch_direction" @dwonload="dwonload_image"
      :removeFirst="removeFirst" @remove_first="remove_poster" @set_image_width="browseStore.dialogViewWidth = true" />

    <div
      class="scroll"
      :class="{'is-auto-fit': browseStore.useAutoViewWidth}"
      @click="handleReaderClick"
      @pointerdown="handleReaderPointerDown"
      @pointermove="handleReaderPointerMove"
      @pointerup="handleReaderPointerUp"
      @pointercancel="handleReaderPointerCancel"
    >
      <!-- 图片容器 -->
      <div class="double-page-img-box" :style="{ maxHeight: browseStore.useAutoViewWidth ? '100%' : 'none' }">
        <bookmark />
        <template v-if="directionDesc">
          <img :style="browseStore.doubleViewStyle" class="double-page-img" :src="imgSrc2" :alt="t('browse.imgLoadError')"
            v-if="imgSrc2" />
          <img :style="browseStore.doubleViewStyle" class="double-page-img" :src="imgSrc1"
            :alt="t('browse.imgLoadError')" />
        </template>
        <template v-else>
          <img :style="browseStore.doubleViewStyle" class="double-page-img" :src="imgSrc1"
            :alt="t('browse.imgLoadError')" />
          <img :style="browseStore.doubleViewStyle" class="double-page-img" :src="imgSrc2" :alt="t('browse.imgLoadError')"
            v-if="imgSrc2" />
        </template>
      </div>
    </div>

    <!-- 解压缩指示器 -->
    <images-loader @page_change="page_change" :key="browseStore.chapterId" />

    <!-- 完成指示器 -->
    <finish-indicator :visible="page >= browseStore.pageCount" @nextChapter="next_chapter" />

    <!-- 页码显示 -->
    <page-number :page="page" :count="browseStore.pageCount" />

    <!-- 分页按钮 -->
    <div class="footer" v-show="config.browseFooter">
      <el-button class="btn" type="warning" plain @click="before_chapter">{{ $t('page.before') }}</el-button>
      <el-slider class="bottom-slider" v-model="page" :min="1" :max="browseStore.pageCount" @change="page_change(page)"
        v-if="browseStore.pageCount > 0 && userConfig.userSlider" />
      <browse-pager ref="pager" @pageChange="page_change" @reloadPage="reload_page" :page="page"
        :count="browseStore.pageCount" v-show="!userConfig.userSlider" />
      <el-button class="btn" type="success" plain @click="next_chapter">{{ $t('page.next') }}</el-button>
    </div>
  </div>

  <!-- 调整图片宽度 -->
  <el-dialog v-model="browseStore.dialogViewWidth" :title="t('browse.title.setViewWidth')" class="dialog-jump-page">
    <p>{{ t('browse.label.useAutoViewWidth') }}</p>
    <el-switch v-model="browseStore.useAutoViewWidth" />
    <template v-if="!browseStore.useAutoViewWidth">
      <p>{{ t('browse.label.setViewWidth') }}</p>
      <el-slider v-model="browseStore.viewWidthValue" :min="0" :max="100" />
    </template>

    <template #footer>
      <div class="dialog-footer">
        <el-button @click="browseStore.dialogViewWidth = false">{{ t('option.cancel') }}</el-button>
        <el-button type="primary" @click="() => { browseStore.set_view_width('double') }">
          {{ t('option.confirm') }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang='ts'>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { config, userConfig } from '@/store';
import chapterListMenu from './components/chapter-list-menu.vue';
import bookmark from './components/bookmark.vue';
import browsePager from '@/components/browse-pager.vue';
import rightSidebar from './components/right-sidebar.vue';
import pageNumber from './components/page-number.vue';
import imagesLoader from './components/imagesLoader.vue';
import finishIndicator from './components/finish-indicator.vue';
import i18n from '@/i18n';
import { useRoute, useRouter } from 'vue-router';
import imageApi from '@/api/image';
import useBrowse from '@/store/browse';
import sBlue from '@/assets/s-blue-high.png';
import { downloadReaderImage, preloadReaderImage } from './utils/reader-image';
import { readerImageRequestOptions } from '@/utils/reader-image-quality';
import { usePagedReaderNavigation } from './composables/use-paged-reader-navigation';
const { t } = i18n.global;

const route = useRoute();
const router = useRouter();

const imgSrc1 = ref(sBlue);
const imgSrc2 = ref(sBlue);

const page = ref(1);
const removeFirst = ref(false);
const browseStore = useBrowse();
// 新皮肤的 legacy-reader-bridge 会在挂载阅读内容前，用漫画表 direction 初始化该值。
// 旧皮肤保持原有的从右到左默认值。
const directionDesc = ref(route.name === 't-reader' ? browseStore.readerFlags.direction : true);
const pager = ref();
const loading = ref(false);
let pageRequestId = 0;

const {
  handleReaderClick,
  handleReaderPointerDown,
  handleReaderPointerMove,
  handleReaderPointerUp,
  handleReaderPointerCancel,
} = usePagedReaderNavigation({
  previous: beforePage,
  next: nextPage,
  canPrevious: () => !loading.value && page.value > 1,
  canNext: () => !loading.value && page.value < browseStore.pageCount,
  toggleControls: toggle_controls,
  isReversed: () => userConfig.pageTurningReverse,
});

/**
 * 页码变更
 * @param page
 */
async function page_change(pageParams: number) {
  page.value = pageParams;
  const index = (pageParams - 1) * 2;
  const pageImage = browseStore.imagePathList[index];
  if (!pageImage) return;
  const requestId = ++pageRequestId;
  loading.value = true;

  try {
    const options = readerImageRequestOptions.value;
    const [nextSrc1, nextSrc2] = await Promise.all([
      imageApi.get({file: pageImage, ...options}),
      index + 1 < browseStore.imagePathList.length
        ? imageApi.get({file: browseStore.imagePathList[index + 1], ...options})
        : Promise.resolve(''),
    ]);
    await Promise.all([preloadReaderImage(nextSrc1), preloadReaderImage(nextSrc2)]);
    if (requestId !== pageRequestId) return;

    // 两张图都解码完成后再原子切换，避免左右页依次闪现。
    imgSrc1.value = nextSrc1;
    imgSrc2.value = nextSrc2;

    browseStore.imageLoaded = true;
    browseStore.page = pageParams;
    browseStore.pageImage = pageImage;
    browseStore.save_latest();
  } finally {
    if (requestId === pageRequestId) loading.value = false;
  }
}

/**
 * 上一页
 */
function beforePage() {
  if (loading.value) return false;
  if (page.value > 1) {
    return page_change(page.value - 1);
  } else {
    ElMessage.warning(t('page.firstPage'));
    return false;
  }
}

/**
 * 下一页
 */
function nextPage() {
  if (loading.value) return false;
  if (page.value < browseStore.pageCount) {
    return page_change(page.value + 1);
  } else {
    ElMessage.warning(t('page.lastPage'));
    return false;
  }
}

/**
 * 重载页面
 */
async function reload_page() {
  // 加载路由参数
  browseStore.load_route_params(route);
  // 加载章节列表
  await browseStore.load_chapter_list();

  // 清空之前图片内容
  browseStore.imageFileList = [];

  browseStore.save_history();
}

/**
 * 上一章节
 * */
async function before_chapter() {
  const index = browseStore.currentChapterIndex;
  const chapterList = browseStore.chapterList;

  if (index == 0) {
    ElMessage.warning(t('page.firstChapter'));
    return false;
  }

  if (!index) return;

  const beforeChapterId = chapterList[index - 1].chapterId;
  change_chapter(beforeChapterId);
}

/**
 * 下一章节
 * */
async function next_chapter() {
  const index = browseStore.currentChapterIndex;
  const chapterList = browseStore.chapterList;

  if (index == chapterList.length - 1) {
    ElMessage.warning(t('page.lastChapter'));
    return false;
  }

  const nextChapterId = chapterList[index + 1].chapterId;
  change_chapter(nextChapterId);
}

/**
 * 选择章节
 * @param index
 */
async function change_chapter(chapterId: number) {
  browseStore.page = 1;
  await router.replace({
    name: route.name === 't-reader' ? 't-reader' : route.name as string,
    params: route.name === 't-reader' ? { chapterId } : {},
    query: {
      ...route.query,
      chapterId: chapterId,
    },
  });

  // 重载页面
  reload_page();
}

// 顶栏与底栏作为一组显示/隐藏，避免出现只有一侧控件可见的中间状态。
function toggle_controls() {
  const visible = !(config.browseTop || config.browseFooter);
  config.browseTop = visible;
  config.browseFooter = visible;
}

/**
 * 下载当前图片
 */
function dwonload_image() {
  if (!browseStore.imageLoaded) return;
  const index = (browseStore.page - 1) * 2;
  const files = new Set(browseStore.imagePathList.slice(index, index + 2));
  for (const file of files) void downloadReaderImage(file);
}

function remove_poster() {
  if (removeFirst.value) {
    browseStore.imagePathList.shift();
    browseStore.imageFileList.shift();
  } else {
    // 添加一张图片对其双页
    browseStore.imagePathList.unshift(browseStore.imagePathList[0]);
    browseStore.imageFileList.unshift(browseStore.imageFileList[0]);
  }

  removeFirst.value = !removeFirst.value;
  pager.value.reload_static();
}

/**
 * 切换阅读方向
 */
function switch_direction() {
  directionDesc.value = !directionDesc.value;
}

onMounted(async () => {
  // 设置浏览模式
  config.browseType = 'double';

  // 双页模式也需要初始化路由参数和章节列表，顶栏通过 currentChapter 展示章节名。
  await reload_page();

  if (removeFirst.value) remove_poster();

  browseStore.load_view_width('double');

})

onBeforeUnmount(() => { pageRequestId++; });
watch(readerImageRequestOptions, () => page_change(page.value));

// 订阅 control-panel 触发的阅读器操作
watch(() => browseStore.readerActionTick.download, (v, ov) => { if (v > (ov || 0)) dwonload_image(); });
watch(() => browseStore.readerActionTick.jumpToPage, (v, ov) => { if (v > (ov || 0) && browseStore.pendingJumpPage) page_change(browseStore.pendingJumpPage); });
watch(() => browseStore.readerActionTick.setImageWidth, (v, ov) => { if (v > (ov || 0)) browseStore.dialogViewWidth = true; });
watch(() => browseStore.readerActionTick.toggleDirection, (v, ov) => { if (v > (ov || 0)) { switch_direction(); browseStore.readerFlags.direction = directionDesc.value; } });
watch(() => browseStore.readerActionTick.toggleRemoveFirst, (v, ov) => { if (v > (ov || 0)) { remove_poster(); browseStore.readerFlags.removeFirst = removeFirst.value; } });
watch(() => browseStore.readerActionTick.beforeChapter, (v, ov) => { if (v > (ov || 0)) before_chapter(); });
watch(() => browseStore.readerActionTick.nextChapter, (v, ov) => { if (v > (ov || 0)) next_chapter(); });
watch(() => browseStore.readerActionTick.changeChapter, (v, ov) => { if (v > (ov || 0) && browseStore.pendingChangeChapterId) change_chapter(browseStore.pendingChangeChapterId); });
// 初始化状态镜像
browseStore.readerFlags.direction = directionDesc.value;
browseStore.readerFlags.removeFirst = removeFirst.value;
</script>

<style src='./style/double-page.less' scoped lang='less'></style>
<style src="./style/pagination.less" scoped lang="less"></style>
