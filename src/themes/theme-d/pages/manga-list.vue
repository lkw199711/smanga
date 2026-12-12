<template>
  <div class="td-manga-list">
    <MangaListControls
      variant="d"
      v-model:keyword="keyword"
      :title="mediaName || '漫画列表'"
      :total="total"
      :applied-keyword="appliedKeyword"
      :order="order"
      :batch="batch"
      :rows="list"
      :scope="JSON.stringify([mediaId, appliedKeyword])"
      :loading="loading"
      :refresh="refreshBatch"
      @search="search"
    >
      <template #filter="{ submitSearch, clearKeyword }">
        <div class="td-filter-panel">
          <div class="td-search">
            <svg class="td-search-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input
              class="td-search-input"
              aria-label="搜索漫画名称"
              enterkeyhint="search"
              type="text"
              v-model="keyword"
              placeholder="搜索漫画名称"
              @keydown.enter="submitSearch"
            />
            <button v-if="keyword" class="td-search-clear" @click="clearKeyword" type="button" aria-label="清空">×</button>
          </div>

          <!-- 排序 chips -->
          <div class="td-sort-chips">
            <button
              v-for="opt in sortOptions"
              :key="opt.value"
              class="td-sort-chip"
              :class="{ 'is-active': order === opt.value }"
              type="button"
              @click="setOrder(opt.value)"
            >{{ opt.label }}</button>
          </div>
        </div>
      </template>

      <div ref="gridStart" aria-hidden="true" />
      <div ref="gridRef" class="td-card-grid">
        <t-manga-card
          v-for="m in list" v-batch-item="batch.item('manga', m)"
          :key="m.mangaId"
          :item="m"
          variant="D"
          :meta="`${m.chapterCount || 0} 章节`"
          @click="router.push(`/t/manga/${m.mangaId}`)"
          @contextmenu="openThemeContextMenu($event, 'manga', m)"
        />
      </div>
      <list-skeleton v-if="loading" />
      <div class="td-empty" v-if="!list.length && !loading">暂无数据</div>
      <media-pager
        v-if="!loading"
        :page="page"
        :page-size="pageSize"
        :count="total"
        :page-size-config="pageSizes"
        @page-change="pageChange"
      />
    </MangaListControls>
  </div>
</template>

<script lang="ts" setup>
import MangaListControls from '@/themes/components/manga-list-controls.vue'
import { refreshBatchPage, useBatchSelection } from '@/themes/composables/use-batch-selection'
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import mangaApi from '@/api/manga'
import { config, userConfig } from '@/store'
import TMangaCard from '@/themes/components/manga-card.vue'
import ListSkeleton from '@/components/list-skeleton.vue'
import MediaPager from '@/components/media-pager.vue'
import { openThemeContextMenu } from '@/themes/context-menu'
import { useAutoPageSize, useThemeListPagination } from '@/themes/composables'
import { themeListKeys } from '@/themes/stores/list-state'

const route = useRoute()
const router = useRouter()
const mediaId = computed(() => Number(route.params.mediaId) || 0)
const list = ref<any[]>([])
const gridRef = ref<HTMLElement | null>(null)
const gridStart = ref<HTMLElement | null>(null)
const mediaName = ref('')
const { autoPageSize, measurementReady } = useAutoPageSize(gridRef, {
  kind: 'manga',
  layoutHeader: gridStart,
  mangaDetailsHeight: 6.4,
  bottomReserve: () => config.isMobile ? 36 : undefined,
  useLayoutViewport: true,
})
const { page, pageSize, pageSizes, setPage } = useThemeListPagination(
  computed(() => themeListKeys.manga(mediaId.value)),
  'manga',
  autoPageSize,
)
const total = ref(0)
const keyword = ref('')
const appliedKeyword = ref('')
const loading = ref(true)

// order 桥接全局 userConfig.order,以保留原来的联动
const order = computed<string>({
  get: () => (userConfig.order as string) || 'updateTimeDesc',
  set: (v: string) => {(userConfig as any).order = v }
})

const sortOptions = [
  { label: '最近更新', value: 'updateTimeDesc' },
  { label: '最早更新', value: 'updateTimeAsc' },
  { label: '名称正序', value: 'nameAsc' },
  { label: '名称倒序', value: 'nameDesc' },
  { label: 'ID 正序', value: 'id' },
]

function search() {
  appliedKeyword.value = keyword.value.trim()
  page.value = 1
  loadData()
}

function setOrder(value: string) {
  order.value = value
  page.value = 1
  loadData()
}

let loadScheduled = false
let loadSequence = 0

function loadData() {
  if (!measurementReady.value) {
    loading.value = true
    return
  }
  if (loadScheduled) return
  loadScheduled = true
  queueMicrotask(() => {
    loadScheduled = false
    void performLoad()
  })
}

function pageChange(nextPage = 1, nextPageSize = pageSize.value) {
  setPage(nextPage, nextPageSize)
  loadData()
}

async function performLoad() {
  const sequence = ++loadSequence
  loading.value = true
  list.value = []
  try {
    const r = await mangaApi.get(mediaId.value, page.value, pageSize.value, order.value, appliedKeyword.value)
    if (sequence !== loadSequence) return
    list.value = r?.list || r?.data?.list || []
    total.value = r?.count || r?.data?.total || 0
    mediaName.value = r?.mediaName || r?.data?.mediaName || ''
  } catch {}
  if (sequence === loadSequence) loading.value = false
}

watch(() => route.params.mediaId, () => {
  keyword.value = ''
  appliedKeyword.value = ''
  mediaName.value = ''
  loadData()
}, { immediate: true })

watch([pageSize, measurementReady], ([value, ready], [oldValue, oldReady]) => {
  if (ready && (value !== oldValue || !oldReady)) loadData()
}, { flush: 'post' })

const batch = useBatchSelection()

function refreshBatch() {
  return refreshBatchPage(loadBatchPage, page.value, () => Math.ceil(total.value / pageSize.value))
}

function loadBatchPage(nextPage: number) {
  setPage(nextPage, pageSize.value)
  return performLoad()
}
</script>

<style scoped>
:global(.td-filter-toggle) { flex: none; display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.5rem 1rem; font-size: 1.3rem; border: 1px solid var(--border); background: var(--bg2); color: var(--fg); border-radius: 999px; cursor: pointer; transition: all .2s; position: relative; }
:global(.td-filter-toggle:hover) { border-color: var(--accent); color: var(--accent); }
:global(.td-filter-toggle.is-open) { border-color: var(--accent); color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, transparent); }
:global(.td-filter-dot) { position: absolute; top: 0.3rem; right: 0.4rem; width: 0.6rem; height: 0.6rem; border-radius: 50%; background: #ef4444; }

.td-filter-panel { display: flex; flex-direction: column; gap: 1rem; }

.td-search { display: flex; align-items: center; gap: 0.6rem; padding: 0.5rem 1rem; border: 1px solid var(--border); background: var(--bg2); border-radius: 999px; transition: border-color .2s; }
.td-search:focus-within { border-color: var(--accent); }
.td-search-icon { color: var(--fg2); flex: none; }
.td-search-input { flex: 1; min-width: 0; border: none; outline: none; background: transparent; font-size: 1.3rem; color: var(--fg); }
.td-search-input::placeholder { color: var(--fg2); }
.td-search-clear { flex: none; border: none; background: transparent; color: var(--fg2); font-size: 1.8rem; line-height: 1; cursor: pointer; padding: 0 0.2rem; }
.td-search-clear:hover { color: var(--fg); }

.td-sort-chips { display: flex; flex-wrap: nowrap; gap: 0.6rem; overflow-x: auto; scrollbar-width: none; }
.td-sort-chips::-webkit-scrollbar { display: none; }
.td-sort-chip { flex: none; padding: 0.4rem 1rem; font-size: 1.2rem; border: 1px solid var(--border); background: var(--bg2); color: var(--fg2); border-radius: 999px; cursor: pointer; transition: all .2s; white-space: nowrap; }
.td-sort-chip:hover { border-color: var(--accent); color: var(--accent); }
.td-sort-chip.is-active { background: var(--accent); border-color: var(--accent); color: #fff; }

@media (max-width: 76.8rem) {
  .td-search-input { font-size: 1.5rem; }
}

@media (max-width: 48rem) {
  :global(.td-filter-toggle:not(.is-open) .manga-list-filter-label) { display: none; }
  :global(.td-filter-toggle) { padding: 0.5rem 0.8rem; }
}

.td-card-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 1.6rem; }

.td-empty { text-align: center; color: var(--fg2); padding: 4rem 0; font-size: 1.3rem; }

@media (max-width: 76.8rem) {
  .td-card-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.2rem;
  }
}

@media (max-width: 48rem) {
  .td-card-grid { gap: 0.8rem; }
}
</style>
