<template>
  <div class="tb-page tb-manga-list">
    <MangaListControls
      variant="b"
      v-model:keyword="keyword"
      :title="(continuous ? feed?.mediaName : mediaName) || '漫画列表'"
      :total="continuous ? feed?.total ?? 0 : total"
      :applied-keyword="appliedKeyword"
      :order="order"
      :batch="batch"
      :rows="continuous ? feed?.rows ?? [] : list"
      :scope="JSON.stringify([mediaId, appliedKeyword, continuous])"
      :loading="continuous ? feed?.loading ?? true : loading"
      :refresh="refreshBatch"
      @search="search"
    >
      <template #search="{ submitSearch, clearKeyword }">
        <div class="tb-search" :class="{ 'is-active': keyword }">
          <span class="tb-search-icon" aria-hidden="true">🔍</span>
          <input
            v-model="keyword"
            class="tb-search-input"
            aria-label="搜索漫画名称"
            enterkeyhint="search"
            :placeholder="`搜索${mediaName || '漫画'}...`"
            @keydown.enter="submitSearch"
          />
          <button
            v-if="keyword"
            class="tb-search-clear"
            title="清空"
            aria-label="清空搜索"
            @click="clearKeyword"
          >×</button>
          <button
            class="tb-search-submit"
            title="搜索"
            aria-label="搜索"
            @click="submitSearch"
          >搜索</button>
        </div>
      </template>
      <template #sort>
        <div class="tb-sort-chips" role="tablist" aria-label="排序方式">
          <button
            v-for="opt in sortOptions"
            :key="opt.value"
            class="tb-sort-chip"
            :class="{ active: order === opt.value }"
            role="tab"
            :aria-selected="order === opt.value"
            @click="setOrder(opt.value)"
          >
            <span class="tb-sort-chip-icon" aria-hidden="true">{{ opt.icon }}</span>
            <span>{{ opt.label }}</span>
          </button>
        </div>
      </template>

      <MangaInfiniteList v-if="continuous" ref="feed" :media-id="mediaId" :order="order" :keyword="appliedKeyword">
        <template #default="{ rows }">
          <div class="tb-grid">
            <t-manga-card
              v-for="m in rows" v-batch-item="batch.item('manga', m)"
              :key="m.mangaId"
              :item="m"
              variant="B"
              :meta="`${m.chapterCount || 0} 章节`"
              @click="goMangaInfo(m)"
              @contextmenu="openThemeContextMenu($event, 'manga', m)"
            />
          </div>
        </template>
        <template #empty><div class="tb-empty">暂无漫画</div></template>
      </MangaInfiniteList>
      <template v-else>
        <div ref="gridStart" aria-hidden="true" />
        <div ref="gridRef" class="tb-grid">
          <t-manga-card
            v-for="m in list" v-batch-item="batch.item('manga', m)"
            :key="m.mangaId"
            :item="m"
            variant="B"
            :meta="`${m.chapterCount || 0} 章节`"
            @click="goMangaInfo(m)"
            @contextmenu="openThemeContextMenu($event, 'manga', m)"
          />
        </div>
        <list-skeleton v-if="loading" />
        <div v-if="list.length === 0 && !loading" class="tb-empty">暂无漫画</div>
        <div ref="gridEnd" class="manga-list-pagination">
          <media-pager
            v-if="!loading"
            :page="page"
            :page-size="pageSize"
            :count="total"
            :page-size-config="pageSizes"
            @page-change="pageChange"
          />
        </div>
      </template>
    </MangaListControls>
  </div>
</template>

<script lang="ts" setup>
import MangaListControls from '@/themes/components/manga-list-controls.vue'
import { refreshBatchPage, useBatchSelection } from '@/themes/composables/use-batch-selection'
import { ref, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import mangaApi from '@/api/manga'
import TMangaCard from '@/themes/components/manga-card.vue'
import ListSkeleton from '@/components/list-skeleton.vue'
import MediaPager from '@/components/media-pager.vue'
import { openThemeContextMenu } from '@/themes/context-menu'
import { useMangaListPagination } from '@/themes/composables/use-manga-list-pagination'
import MangaInfiniteList from '@/themes/components/manga-infinite-list.vue'
import { preferencesStore } from '@/store/preferences'

const router = useRouter()
const route = useRoute()
const mediaId = computed(() => Number(route.params.mediaId) || 0)

const list = ref<any[]>([])
const gridRef = ref<HTMLElement | null>(null)
const continuous = computed(() => preferencesStore.mangaListLayout === 'infinite')
const feed = ref<InstanceType<typeof MangaInfiniteList> | null>(null)
const gridStart = ref<HTMLElement | null>(null)
const gridEnd = ref<HTMLElement | null>(null)
const keyword = ref('')
const appliedKeyword = ref('')
const order = ref('updateTimeDesc')
const { page, pageSize, pageSizes, setPage, measurementReady } = useMangaListPagination(mediaId, gridRef, gridStart, gridEnd)
const total = ref(0)
const loading = ref(true)
const mediaName = ref('')

const sortOptions = [
  { value: 'updateTimeDesc', label: '最近更新', icon: '🕒' },
  { value: 'createTimeDesc', label: '最近添加', icon: '✨' },
  { value: 'name', label: 'A → Z', icon: '⇅' },
  { value: 'nameDesc', label: 'Z → A', icon: '⇵' },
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

watch(() => route.params.mediaId, () => {
  keyword.value = ''
  appliedKeyword.value = ''
  mediaName.value = ''
  order.value = 'updateTimeDesc'
  loadData()
}, { immediate: true })

watch([pageSize, measurementReady], ([value, ready], [oldValue, oldReady]) => {
  if (ready && (value !== oldValue || !oldReady)) loadData()
}, { flush: 'post' })

let loadScheduled = false
let loadSequence = 0

function loadData() {
  if (continuous.value) return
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
  if (continuous.value) return
  const sequence = ++loadSequence
  loading.value = true
  list.value = []
  try {
    const res = await mangaApi.get(mediaId.value, page.value, pageSize.value, order.value, appliedKeyword.value)
    if (sequence !== loadSequence) return
    list.value = res?.list || res?.data?.list || []
    total.value = res?.count || res?.data?.count || 0
    mediaName.value = res?.mediaName || res?.data?.mediaName || mediaName.value
  } catch (e) { /* empty */ }
  if (sequence === loadSequence) loading.value = false
}

function goMangaInfo(m: any) {
  router.push(`/t/manga/${m.mangaId}`)
}

const batch = useBatchSelection()

watch(continuous, (enabled) => {
  if (enabled) loadSequence++
  else loadData()
})

function refreshBatch() {
  if (continuous.value) return feed.value?.refresh()
  return refreshBatchPage(loadBatchPage, page.value, () => Math.ceil(total.value / pageSize.value))
}

function loadBatchPage(nextPage: number) {
  setPage(nextPage, pageSize.value)
  return performLoad()
}
</script>

<style scoped>
:global(.tb-filter-toggle) {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.5rem 1rem;
  font-size: 1.25rem;
  font-weight: 600;
  color: #4b5563;
  background: rgba(255, 255, 255, 0.8);
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: 999px;
  cursor: pointer;
  flex-shrink: 0;
  transition: all 0.15s;
}

:global(.tb-filter-toggle:hover) {
  background: rgba(255, 255, 255, 1);
  color: #1f2937;
}

:global(.tb-filter-toggle.is-open) {
  color: #2563eb;
  background: rgba(37, 99, 235, 0.1);
  border-color: rgba(37, 99, 235, 0.3);
}

:global(.tb-filter-toggle-icon) {
  font-size: 1.3rem;
  line-height: 1;
}

:global(.tb-filter-dot) {
  position: absolute;
  top: 0.2rem;
  right: 0.4rem;
  width: 0.7rem;
  height: 0.7rem;
  background: #ef4444;
  border-radius: 50%;
  box-shadow: 0 0 0 2px #fff;
}


.tb-search {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.4rem 0.4rem 0.4rem 1.2rem;
  background: rgba(255, 255, 255, 0.7);
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: 999px;
  transition: background 0.15s, border-color 0.15s, box-shadow 0.15s;
}

.tb-search:focus-within,
.tb-search.is-active {
  background: #fff;
  border-color: #2563eb;
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
}

.tb-search-icon {
  font-size: 1.4rem;
  color: #6b7280;
  flex-shrink: 0;
}

.tb-search-input {
  flex: 1;
  min-width: 0;
  padding: 0.6rem 0;
  font-size: 1.4rem;
  border: none;
  outline: none;
  background: transparent;
  color: #1f2937;
}

.tb-search-input::placeholder {
  color: rgba(0, 0, 0, 0.4);
}

.tb-search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.4rem;
  height: 2.4rem;
  padding: 0;
  font-size: 1.4rem;
  line-height: 1;
  color: #6b7280;
  background: rgba(0, 0, 0, 0.08);
  border: none;
  border-radius: 50%;
  cursor: pointer;
  transition: background 0.15s;
}

.tb-search-clear:hover {
  background: rgba(0, 0, 0, 0.15);
  color: #1f2937;
}

.tb-search-submit {
  padding: 0.7rem 1.6rem;
  font-size: 1.3rem;
  font-weight: 600;
  color: #fff;
  background: #2563eb;
  border: none;
  border-radius: 999px;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.15s, transform 0.1s;
}

.tb-search-submit:hover {
  background: #1d4ed8;
}
.tb-search-submit:active {
  transform: scale(0.96);
}

.tb-sort-chips {
  display: flex;
  gap: 0.6rem;
  overflow-x: auto;
  scrollbar-width: none;
  padding-bottom: 0.2rem;
  margin: 0 -0.2rem;
}
.tb-sort-chips::-webkit-scrollbar { display: none; }

.tb-sort-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.6rem 1.2rem;
  font-size: 1.25rem;
  font-weight: 500;
  color: #4b5563;
  background: rgba(255, 255, 255, 0.7);
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: all 0.15s;
}

.tb-sort-chip:hover {
  background: #fff;
  color: #1f2937;
}

.tb-sort-chip.active {
  color: #fff;
  background: #2563eb;
  border-color: #2563eb;
  box-shadow: 0 2px 6px rgba(37, 99, 235, 0.3);
}

.tb-sort-chip-icon {
  font-size: 1.3rem;
  line-height: 1;
}

@media (max-width: 76.8rem) {
  .tb-search-input { font-size: 1.5rem; }
}

.tb-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
  column-gap: 1.6rem;
  row-gap: 1.2rem;
}

.tb-empty {
  text-align: center;
  padding: 6rem;
  color: #6b7280;
}

@media (max-width: 76.8rem) {
  .tb-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.2rem;
  }
}

@media (max-width: 48rem) {
  .tb-grid { gap: 0.8rem; }
}
</style>
