<template>
  <section ref="container" class="manga-infinite-list" :style="{ minHeight: hasMore && rows.length ? `${screenHeight + 12}px` : undefined }">
    <slot :rows="rows" />
    <ListSkeleton v-if="loading && !rows.length" />
    <div v-else-if="failed" class="manga-infinite-list__status">
      <span role="status">{{ $t('mangaListLayout.loadFailed') }}</span>
      <button type="button" @click="loadMore">{{ $t('mangaListLayout.retry') }}</button>
    </div>
    <slot v-else-if="!rows.length" name="empty" />
    <p v-else-if="loading" class="manga-infinite-list__status" role="status">{{ $t('mangaListLayout.loadingMore') }}</p>
    <div v-if="hasMore && rows.length" ref="bottom" class="manga-infinite-list__bottom" aria-hidden="true" />
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import mangaApi from '@/api/manga'
import ListSkeleton from '@/components/list-skeleton.vue'
import { config, mangaListTitlePreference } from '@/store'
import type { mangaType } from '@/type/manga'
import { countFittingRows, estimateMangaRowHeight, fitMangaTitleLines, mangaCardRemSize, visibleMobileNavHeight } from '@/views/composables/manga-list-sizing'

const props = defineProps<{
  mediaId: number
  order: string
  keyword?: string
  parentPath?: string
}>()

const container = ref<HTMLElement | null>(null)
const bottom = ref<HTMLElement | null>(null)
const rows = shallowRef<mangaType[]>([])
const total = ref(0)
const mediaName = ref('')
const loading = ref(true)
const failed = ref(false)
const hasMore = ref(true)
const screenHeight = ref(0)
const automaticTitleLines = ref<1 | 2>(1)
const seen = new Set<number>()
let scrollPort: HTMLElement | null = null
let previousScrollTop = 0
let revision = 0
let nextPage = 1
let pageSize = 1

function findScrollPort() {
  let parent = container.value?.parentElement
  while (parent) {
    if (['auto', 'scroll'].includes(getComputedStyle(parent).overflowY)) return parent
    parent = parent.parentElement
  }
  return null
}

function scrollTop() {
  return scrollPort?.scrollTop ?? window.scrollY
}

function viewportBottom() {
  return Math.min(window.innerHeight, scrollPort?.getBoundingClientRect().bottom ?? window.innerHeight)
}

function measureScreen() {
  const top = (container.value?.getBoundingClientRect().top ?? 0) + scrollTop()
  const bottom = viewportBottom()
  screenHeight.value = Math.max(1, bottom - top)
  const grid = container.value?.firstElementChild
  if (!grid) return 1

  const style = getComputedStyle(grid)
  const tracks = style.gridTemplateColumns.split(/\s+/).map(track => Number.parseFloat(track))
    .filter(width => Number.isFinite(width) && width > 0)
  const columns = tracks.length || 1
  const width = tracks[0] ?? grid.clientWidth
  const rootFontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 10
  const cardRemSize = config.isMobile ? mangaCardRemSize(grid, rootFontSize) : rootFontSize
  const rowGap = Number.parseFloat(style.rowGap) || 0
  const usableHeight = config.isMobile ? screenHeight.value - visibleMobileNavHeight(bottom) : screenHeight.value
  const preference = mangaListTitlePreference.value
  if (preference === 'auto') {
    automaticTitleLines.value = fitMangaTitleLines(width, cardRemSize, usableHeight, rowGap)
  }
  const titleLines = preference === 'auto' ? automaticTitleLines.value : preference
  const rowHeight = config.isMobile
    ? estimateMangaRowHeight(width, cardRemSize, titleLines)
    : width * 4 / 3 + 4.6 * rootFontSize
  const visibleRows = countFittingRows(usableHeight, rowHeight, rowGap)
  return Math.min(120, columns * visibleRows)
}

async function loadMore() {
  if (loading.value || !hasMore.value) return
  const requestRevision = revision
  const page = nextPage
  loading.value = true
  failed.value = false

  try {
    const result = props.parentPath === undefined
      ? await mangaApi.get(props.mediaId, page, pageSize, props.order, props.keyword)
      : await mangaApi.get_by_parent_path(props.parentPath, page, pageSize, props.order)
    if (requestRevision !== revision) return

    const data = result?.data
    const batch: mangaType[] = result?.list ?? data?.list ?? []
    const count: number | undefined = result?.count ?? data?.count ?? data?.total
    const added = batch.filter((item) => {
      if (item.mangaId === undefined) return true
      if (seen.has(item.mangaId)) return false
      seen.add(item.mangaId)
      return true
    })
    rows.value = [...rows.value, ...added]
    total.value = count ?? rows.value.length
    mediaName.value = result?.mediaName ?? data?.mediaName ?? mediaName.value
    nextPage++
    hasMore.value = batch.length > 0 && (count === undefined ? batch.length >= pageSize : page * pageSize < count)
  } catch {
    if (requestRevision === revision) failed.value = true
  } finally {
    if (requestRevision === revision) loading.value = false
  }
}

function onScroll() {
  const top = scrollTop()
  const movingDown = top > previousScrollTop
  previousScrollTop = top
  if (movingDown && !failed.value && bottom.value && bottom.value.getBoundingClientRect().bottom <= viewportBottom() + 2) {
    void loadMore()
  }
}

function refresh() {
  revision++
  nextPage = 1
  rows.value = []
  seen.clear()
  total.value = 0
  mediaName.value = ''
  hasMore.value = true
  loading.value = false
  previousScrollTop = 0
  const scrollElement = scrollPort ?? document.scrollingElement
  if (scrollElement) scrollElement.scrollTop = 0
  // Keep the offset stable while appending pages, including after a viewport resize.
  pageSize = measureScreen()
  return loadMore()
}

watch(() => [props.mediaId, props.order, props.keyword, props.parentPath], refresh, { flush: 'post' })
watch(mangaListTitlePreference, measureScreen, { flush: 'post' })

onMounted(() => {
  scrollPort = findScrollPort()
  const target = scrollPort ?? window
  target.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', measureScreen)
  void refresh()
})

onBeforeUnmount(() => {
  revision++
  const target = scrollPort ?? window
  target.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', measureScreen)
})

defineExpose({ rows, total, mediaName, loading, refresh, automaticTitleLines })
</script>

<style scoped>
.manga-infinite-list {
  display: flex;
  flex-direction: column;
}

.manga-infinite-list__status {
  margin-block: 1.2rem;
  text-align: center;
}

.manga-infinite-list__status button {
  margin-inline-start: 0.6rem;
}

.manga-infinite-list__bottom {
  flex: none;
  height: 1px;
  margin-block-start: auto;
}
</style>
