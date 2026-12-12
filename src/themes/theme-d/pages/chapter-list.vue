<template>
  <div class="td-chapter-list"
    v-list-swipe="{ page, pageSize, total: total, disabled: loading || !infoReady, pageChange: onPageChange }">
    <div class="td-header">
      <div class="td-back" @click="goBack">
        <span>←</span>
        <span>返回</span>
      </div>
      <div class="td-title">{{ mangaInfo.mangaName || '章节列表' }}</div>
      <div class="td-actions">
        <select v-model="order" class="td-select" @change="onPageChange(1)">
          <option value="number">序号正序</option>
          <option value="numberDesc">序号倒序</option>
          <option value="name">名称 A-Z</option>
          <option value="nameDesc">名称 Z-A</option>
        </select>
        <button class="td-btn-icon" @click="toggleCollect">
          <span v-if="isCollected">★</span>
          <span v-else>☆</span>
        </button>
      </div>
    </div>

    <div class="td-content">
      <div class="td-manga-info">
        <div class="td-cover">
          <t-cover variant="D" :seed="Number(mangaId)" :file="mangaInfo.mangaCover || ''" cover-kind="manga" :cover-id="Number(mangaId)" :cover-version="mangaInfo.updateTime" />
        </div>
        <div class="td-info">
          <div class="td-author" v-if="mangaInfo.author">作者：{{ mangaInfo.author }}</div>
          <div class="td-desc" v-if="mangaInfo.describe">{{ mangaInfo.describe }}</div>
          <div class="td-meta">
            <span>{{ total }} 章节</span>
            <span v-if="mangaInfo.publishDate">{{ formatDate(mangaInfo.publishDate) }}</span>
          </div>
        </div>
      </div>

      <div class="td-chapters">
        <div class="td-section-title">章节列表</div>
        <BatchToolbar
          :batch="batch"
          kind="chapter"
          :rows="chapterList"
          :scope="mangaId ?? 0"
          :disabled="loading || !infoReady"
          :owner-manga-id="mangaId ?? 0"
          :refresh="refreshBatch"
        />
        <div ref="listRef" class="td-chapter-grid">
          <t-chapter-item
            v-for="(ch, idx) in chapterList" v-batch-item="batch.item('chapter', ch)"
            :key="ch.chapterId"
            :item="ch"
            variant="D"
            @click="goRead(ch, idx)"
            @contextmenu="openThemeContextMenu($event, 'chapter', ch)"
          />
        </div>
        <list-skeleton v-if="loading" />
        <div v-if="chapterList.length === 0 && !loading" class="td-empty">暂无章节</div>

        <media-pager
          v-if="!loading"
          :page="page"
          :page-size="pageSize"
          :count="total"
          :page-size-config="pageSizes"
          @page-change="onPageChange"
        />
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import BatchToolbar from '@/themes/components/batch-toolbar.vue'
import { refreshBatchPage, useBatchSelection } from '@/themes/composables/use-batch-selection'
import { ref, onMounted, watch, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import mangaApi from '@/api/manga'
import chapterApi from '@/api/chapter'
import collectApi from '@/api/collect'
import TCover from '@/themes/components/media-cover.vue'
import TChapterItem from'@/themes/components/chapter-item.vue'
import MediaPager from '@/components/media-pager.vue'
import ListSkeleton from '@/components/list-skeleton.vue'
import { userConfig, globalData } from '@/store'
import { openThemeContextMenu } from '@/themes/context-menu'
import { useAutoPageSize, useThemeListPagination } from '@/themes/composables'
import { themeListKeys } from '@/themes/stores/list-state'

const router = useRouter()
const route = useRoute()

const mangaInfo = ref<any>({})
const chapterList = ref<any[]>([])
const listRef = ref<HTMLElement | null>(null)
const isCollected = ref(false)
const mangaId = ref<number | null>(null)
const infoReady = ref(false)
const order = computed({ get: () => userConfig.chapterOrder, set: (v) => { userConfig.chapterOrder = v } })
const { autoPageSize, measurementReady, recalculate } = useAutoPageSize(listRef, { kind: 'chapter' })
const { page, pageSize, pageSizes, setPage } = useThemeListPagination(
  computed(() => themeListKeys.chapter(mangaId.value)),
  'chapter',
  autoPageSize,
)
const total = ref(0)
const loading = ref(true)
let loadSequence = 0

function onPageChange(p = 1, size = pageSize.value) {
  setPage(p, size)
  loadChapters()
}

onMounted(async () => {
  mangaId.value = Number(route.params.mangaId)
  if (mangaId.value) {
    await loadMangaInfo()
    infoReady.value = true
    recalculate()
    await loadChapters()
    await checkCollectStatus()
  }
})

watch(() => route.params.mangaId, async (newMangaId) => {
  if (newMangaId) {
    infoReady.value = false
    mangaId.value = Number(newMangaId)
    await loadMangaInfo()
    infoReady.value = true
    recalculate()
    await loadChapters()
    await checkCollectStatus()
  }
})

// 监听全局排序变化
watch(() => userConfig.chapterOrder, () => {
  if (mangaId.value) onPageChange(1)
})

watch([pageSize, measurementReady], ([value, ready], [oldValue, oldReady]) => {
  if (infoReady.value && ready && (value !== oldValue || !oldReady)) void loadChapters()
}, { flush: 'post' })

async function loadMangaInfo() {
  if (!mangaId.value) return
  try {
    const res = await mangaApi.get_manga_info(mangaId.value)
    mangaInfo.value = res || {}
  } catch (e) {
    mangaInfo.value = {}
  }
}

async function loadChapters() {
  if (!mangaId.value) return
  if (!infoReady.value || !measurementReady.value) {
    loading.value = true
    return
  }
  const sequence = ++loadSequence
  loading.value = true
  chapterList.value = []
  try {
    const res = await chapterApi.get({
      mangaId: mangaId.value,
      page: page.value,
      pageSize: pageSize.value,
      order: order.value
    })
    if (sequence !== loadSequence) return
    chapterList.value = res?.list || []
    total.value = res?.count || 0
  } catch (e) {
    if (sequence !== loadSequence) return
    chapterList.value = []
    total.value = 0
  }
  if (sequence === loadSequence) loading.value = false
}

async function checkCollectStatus() {
  if (!mangaId.value) return
  try {
    isCollected.value = await collectApi.is_collect('manga', mangaId.value)
  } catch (e) {
    isCollected.value = false
  }
}

async function toggleCollect() {
  if (!mangaId.value) return
  try {
    if (isCollected.value) {
      await collectApi.remove_collect('manga', mangaId.value)
    } else {
      await collectApi.add_collect({ collectType: 'manga', mangaId: mangaId.value, mediaId: mangaInfo.value.mediaId })
    }
    isCollected.value = !isCollected.value
  } catch (e) {
    console.error('收藏操作失败:', e)
  }
}

function formatDate(dateStr: string) {
  if (!dateStr) return ''
  return dateStr.split(' ')[0]
}

function goBack() {
  router.back()
}

function goRead(ch: any, idx: number) {
  if (!mangaId.value || !ch.chapterId) return
  
  globalData.chapterList = chapterList.value
  globalData.chapterIndex = idx
  globalData.chapterName = ch.chapterName || ''
  globalData.mangaName = mangaInfo.value.mangaName || globalData.mangaName
  
  router.push(`/t/reader/${ch.chapterId}`)
}

const batch = useBatchSelection()

function refreshBatch() {
  return refreshBatchPage(loadBatchPage, page.value, () => Math.ceil(total.value / pageSize.value))
}

function loadBatchPage(nextPage: number) {
  setPage(nextPage, pageSize.value)
  return loadChapters()
}
</script>

<style scoped>
.td-chapter-list {
  padding: 2.4rem;
  min-height: 100vh;
}

.td-header {
  display: flex;
  align-items: center;
  margin-bottom: 2.4rem;
  gap: 1.6rem;
}

.td-back {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1.3rem;
  color: #6b7280;
  cursor: pointer;
  padding: 0.6rem 1.2rem;
  border-radius: 0.6rem;
  transition: background 0.15s;
}

.td-back:hover {
  background: #f3f4f6;
}

.td-title {
  font-size: 1.8rem;
  font-weight: 700;
  color: #111827;
}

.td-actions {
  margin-left: auto;
}

.td-btn-icon {
  width: 3.6rem;
  height: 3.6rem;
  border: none;
  background: transparent;
  border-radius: 50%;
  cursor: pointer;
  font-size: 1.8rem;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s;
}

.td-btn-icon:hover {
  background: #f3f4f6;
}

.td-content {
  display: grid;
  grid-template-columns: 30rem 1fr;
  gap: 3.2rem;
}

.td-manga-info {
  display: flex;
  flex-direction: column;
  gap: 1.6rem;
}

.td-cover {
  width: 100%;
  aspect-ratio: 3 / 4;
  border-radius: 1.2rem;
  overflow: hidden;
  box-shadow: 0 0.4rem 1.2rem rgba(0, 0, 0, 0.08);
}

.td-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.td-cover-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 4.8rem;
  background: linear-gradient(135deg, #dbeafe, #bfdbfe);
}

.td-info {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}

.td-author {
  font-size: 1.3rem;
  color: #6b7280;
}

.td-desc {
  font-size: 1.3rem;
  color: #374151;
  line-height: 1.5;
}

.td-meta {
  display: flex;
  gap: 1.6rem;
  font-size: 1.2rem;
  color: #9ca3af;
}

.td-chapters {
  display: flex;
  flex-direction: column;
  gap: 1.6rem;
}

.td-section-title {
  font-size: 1.6rem;
  font-weight: 700;
  color: #111827;
}

.td-chapter-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(28rem, 1fr));
  gap: 1.2rem;
}

.td-empty {
  text-align: center;
  padding: 6rem;
  color: #9ca3af;
}

@media (max-width: 76.8rem) {
  .td-content {
    grid-template-columns: 1fr;
  }
  
  .td-chapter-grid {
    grid-template-columns: 1fr;
  }
}
</style>
