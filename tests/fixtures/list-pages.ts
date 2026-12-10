import { computed, createApp, h, ref, nextTick, type Component } from 'vue'
import { createRouter, createMemoryHistory, RouterView, useRoute } from 'vue-router'
import pinia from '@/store/pinia'
import { config, userConfig } from '@/store'
import { preferencesStore, type ShellTheme } from '@/store/preferences'
import useBrowseStore from '@/store/browse'
import useSearchStore from '@/store/search'
import useCollectStore from '@/views/collect/collect-store'
import i18n from '@/i18n'
import { registerDirectives } from '@/utils/directives'
import CollectA from '@/themes/theme-a/pages/collect.vue'
import CollectB from '@/themes/theme-b/pages/collect.vue'
import CollectD from '@/themes/theme-d/pages/collect.vue'
import LegacyCollect from '@/views/collect/index.vue'
import LegacyTagList from '@/views/tag-list/index.vue'
import LegacySearch from '@/views/search/index.vue'
import LegacyTopNav from '@/layout/components/top-nav.vue'
import MangaCard from '@/themes/components/manga-card.vue'
import ChapterItem from '@/themes/components/chapter-item.vue'
import { resolveLayout } from '@/themes/resolver'
import ThemeBridge from '@/themes/bridge.vue'

const fixtureManga = { mangaId: 1, mangaName: 'Shared manga', mangaCover: 'manga.webp', updateTime: '2025-01-01' }
const fixtureChapter = { chapterId: 1, chapterName: 'Shared chapter', chapterCover: 'chapter.webp', updateTime: '2025-02-01' }
const Library = {
  render: () => h('div', { class: 'test-library' }, [
    h(MangaCard, { item: { ...fixtureManga, updateTime: new Date(fixtureManga.updateTime).toLocaleString() } }),
    h(ChapterItem, { item: { ...fixtureChapter, updateTime: new Date(fixtureChapter.updateTime).toLocaleString() } }),
  ]),
}
const MangaDetail = {
  setup() {
    const route = useRoute()
    return () => h('div', {
      class: 'test-manga-detail',
      'data-manga-id': route.params.mangaId ?? route.query.mangaId,
    }, [route.name === 'manga-info' ? h(LegacyTopNav) : null, 'Manga detail'])
  },
}
const Reader = { render: () => h('div', { class: 'test-reader' }, 'Reader') }
const pages: Record<string, Component> = {
  a: CollectA, b: CollectB, d: CollectD, library: Library,
  legacy: LegacyCollect,
  route: RouterView,
}
const current = ref('library')
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', name: 'fixture', component: Library },
    { path: '/tag-list', name: 'tag-list', component: LegacyTagList },
    { path: '/search', name: 'search', component: LegacySearch },
    { path: '/manga-info', name: 'manga-info', component: MangaDetail, meta: { view: 'list' } },
    { path: '/flow', name: 'flow', component: Reader },
    { path: '/t/reader/:chapterId', name: 't-reader', component: Reader },
    {
      path: '/t',
      component: {
        setup() {
          const layout = computed(() => resolveLayout(preferencesStore.shellTheme))
          return () => h(layout.value)
        },
      },
      children: [
        { path: 'tags', name: 't-tag-list', component: ThemeBridge, props: { page: 'tag-list' } },
        { path: 'search', name: 't-search', component: ThemeBridge, props: { page: 'search' } },
        { path: 'manga/:mangaId', name: 't-manga-info', component: MangaDetail },
      ],
    },
  ],
})
const app = createApp(() => h(pages[current.value], { key: current.value }))
app.use(pinia).use(i18n).use(router)
registerDirectives(app)

await router.isReady()
app.mount('#app')
Object.assign(window, {
  async showPage(name: string) {
    current.value = name
    await nextTick()
    const scroll = document.querySelector('#scroll')
    if (scroll) scroll.scrollTop = 0
  },
  configureLegacy() {
    const browse = useBrowseStore()
    browse.mangaListPage = 20
    browse.mangaListPageSizeCache = 10
  },
  setLegacyRestore(page: number) {
    useCollectStore().positions.manga = { page, pageSize: 10 }
  },
  reverseChapterOrder() {
    userConfig.chapterOrder = 'nameDesc'
  },
  async showTagRoute(theme: ShellTheme, mobile: boolean) {
    preferencesStore.setShellTheme(theme)
    config.isMobile = mobile
    userConfig.openNewTab = false
    await router.push(theme === 'Legacy' ? '/tag-list' : '/t/tags')
    current.value = 'route'
  },
  async showSearchRoute(theme: ShellTheme, q: string, mobile: boolean) {
    preferencesStore.setShellTheme(theme)
    preferencesStore.mangaPageSize = 0
    preferencesStore.chapterPageSize = 0
    config.isMobile = mobile
    config.screenType = mobile ? 'small' : 'large'
    userConfig.openNewTab = false
    if (theme === 'Legacy') useSearchStore().submitSearch(q, 'manga')
    await router.push(theme === 'Legacy' ? '/search' : { name: 't-search', query: { q } })
    current.value = 'route'
  },
  changeSearchKeyword(q: string) {
    return router.push({ name: 't-search', query: { q } })
  },
  changeMangaSearchOrder(order: string) {
    userConfig.order = order
  },
  backFromDetail() {
    router.back()
  },
})
