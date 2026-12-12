import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import searchApi from '@/api/search'
import { userConfig } from '@/store'
import { useThemeListStateStore, type ThemeListPosition } from '@/themes/stores/list-state'
import { refreshBatchPage, useBatchSelection } from './use-batch-selection'
import { useAutoPageSize } from './use-auto-page-size'
import { usePageSize } from './use-page-size'
import { useGoRead } from './go-read'

export function useThemeSearchNavigation() {
  const router = useRouter()
  const listState = useThemeListStateStore()

  return (text: string) => {
    const q = text.trim()
    if (!q) return
    if (router.currentRoute.value.name !== 't-search') listState.resetSearch()
    return router.push({ name: 't-search', query: { q } })
  }
}

export function useThemeSearchPage() {
  const router = useRouter()
  const route = useRoute()
  const listState = useThemeListStateStore()
  const queryKeyword = computed(() => String(route.query.q || '').trim())
  const saved = listState.search
  const restore = Boolean(queryKeyword.value && saved.searched && saved.keyword === queryKeyword.value)
  const tab = ref(restore ? saved.tab : 'manga')
  const keyword = ref(queryKeyword.value)
  const batchKeyword = ref(keyword.value)
  const orderBy = computed(() => tab.value === 'manga' ? userConfig.order : userConfig.chapterOrder)
  const restorePage = restore && saved.orderBy === orderBy.value
  const page = ref(restorePage ? saved.page : 1)
  const activePageSize = ref(restorePage ? saved.pageSize : 0)
  let followsAutomaticPageSize = !restorePage || saved.followsAutomaticPageSize

  const list = ref<any[]>([])
  const count = ref(0)
  const loading = ref(Boolean(keyword.value))
  const searched = ref(Boolean(keyword.value))
  const listRef = ref<HTMLElement | null>(null)
  const listStart = ref<HTMLElement | null>(null)
  const { autoPageSize, measurementReady } = useAutoPageSize(listRef, {
    kind: tab, layoutHeader: listStart, useItemEstimate: true, useLayoutViewport: true,
  })
  const { pageSizes, defaultPageSize } = usePageSize(tab, autoPageSize)
  const { goRead } = useGoRead({ withPageJump: true })
  const batch = useBatchSelection()
  let pendingRequest: ThemeListPosition | null = null
  let searchSequence = 0

  function savePosition() {
    listState.saveSearch({
      keyword: batchKeyword.value, tab: tab.value, orderBy: orderBy.value,
      page: page.value, pageSize: activePageSize.value,
      followsAutomaticPageSize, searched: searched.value,
    })
  }

  async function load(position: ThemeListPosition) {
    const sequence = ++searchSequence
    const q = batchKeyword.value
    list.value = []
    searched.value = Boolean(q)
    loading.value = Boolean(q)
    page.value = position.page
    activePageSize.value = position.pageSize
    pendingRequest = null
    savePosition()
    if (!q) {
      count.value = 0
      return
    }
    if (!measurementReady.value) {
      pendingRequest = position
      return
    }

    const kind = tab.value
    const order = orderBy.value
    const size = followsAutomaticPageSize ? defaultPageSize.value : position.pageSize
    const target = followsAutomaticPageSize && position.pageSize > 0
      ? Math.floor(((position.page - 1) * position.pageSize) / size) + 1
      : position.page
    page.value = target
    activePageSize.value = size
    savePosition()

    try {
      let result = await searchApi.get(q, kind, target, size, order)
      if (sequence !== searchSequence) return
      const total = Number(result?.count || 0)
      const actualPage = Math.min(target, Math.max(1, Math.ceil(total / size)))
      if (actualPage < target && total > 0) {
        result = await searchApi.get(q, kind, actualPage, size, order)
        if (sequence !== searchSequence) return
      }
      page.value = actualPage
      list.value = result?.list || []
      count.value = Number(result?.count || 0)
      savePosition()
    } catch {
      if (sequence !== searchSequence) return
      count.value = 0
    } finally {
      if (sequence === searchSequence) loading.value = false
    }
  }

  function submitSearch() {
    const q = keyword.value.trim()
    batchKeyword.value = q
    void load({ page: 1, pageSize: activePageSize.value })
    if (queryKeyword.value !== q) {
      void router.replace({ name: 't-search', query: { ...route.query, q: q || undefined } })
    }
  }

  function page_change(nextPage: number, size = activePageSize.value || defaultPageSize.value) {
    if (size !== activePageSize.value) followsAutomaticPageSize = size === defaultPageSize.value
    return load({ page: nextPage, pageSize: size })
  }

  function refreshBatch() {
    return refreshBatchPage(
      p => page_change(p),
      page.value,
      () => Math.ceil(count.value / (activePageSize.value || defaultPageSize.value)),
    )
  }

  function go_manga(item: { mangaId?: number }) {
    if (item.mangaId) return router.push(`/t/manga/${item.mangaId}`)
  }

  watch(queryKeyword, q => {
    if (route.name !== 't-search' || q === batchKeyword.value) return
    keyword.value = q
    batchKeyword.value = q
    followsAutomaticPageSize = true
    void load({ page: 1, pageSize: 0 })
  })

  watch([tab, orderBy], ([kind], [previousKind]) => {
    if (kind !== previousKind) {
      followsAutomaticPageSize = true
      void load({ page: 1, pageSize: 0 })
    } else if (batchKeyword.value) {
      void load({ page: 1, pageSize: activePageSize.value })
    }
  })

  watch([defaultPageSize, measurementReady], ([size, ready]) => {
    if (!ready) return
    if (pendingRequest) {
      void load(pendingRequest)
    } else if (searched.value && followsAutomaticPageSize && size !== activePageSize.value) {
      void load({ page: page.value, pageSize: activePageSize.value })
    }
  }, { flush: 'post' })

  onMounted(() => {
    if (batchKeyword.value) void load({ page: page.value, pageSize: activePageSize.value })
  })
  onBeforeUnmount(() => { searchSequence++ })

  return {
    tab, keyword, batchKeyword, list, page, count, loading, searched, listRef, listStart,
    activePageSize, pageSizes, defaultPageSize, batch, submitSearch, page_change,
    refreshBatch, go_manga, go_read: goRead,
  }
}
