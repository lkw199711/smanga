import { computed, createApp, h, ref, nextTick, type Component } from 'vue'
import { createRouter, createMemoryHistory, RouterView, useRoute } from 'vue-router'
import pinia from '@/store/pinia'
import { config, userConfig } from '@/store'
import { useSessionStore } from '@/store/session'
import { preferencesStore, type ShellTheme } from '@/store/preferences'
import useBrowseStore from '@/store/browse'
import useCollectStore from '@/views/collect/collect-store'
import i18n from '@/i18n'
import { registerDirectives } from '@/utils/directives'
import LegacyCollect from '@/views/collect/index.vue'
import LegacyTagList from '@/views/tag-list/index.vue'
import LegacyMangaList from '@/views/manga-list/index.vue'
import LegacyTopNav from '@/layout/components/top-nav.vue'
import MangaCard from '@/themes/components/manga-card.vue'
import ChapterItem from '@/themes/components/chapter-item.vue'
import { resolveLayout } from '@/themes/resolver'
import ThemeBridge from '@/themes/bridge.vue'
import LegacyMangaInfoBridge from '@/themes/legacy-manga-info-bridge.vue'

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
    return () => route.params.mangaId === '2780' ? h(LegacyMangaInfoBridge) : h('div', {
      class: 'test-manga-detail',
      'data-manga-id': route.params.mangaId ?? route.query.mangaId,
    }, 'Manga detail')
  },
}
const pages: Record<string, Component> = {
  library: Library,
  legacy: LegacyCollect,
  route: RouterView,
}
const current = ref('library')
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', name: 'fixture', component: Library },
    { path: '/tag-list', name: 'tag-list', component: LegacyTagList },
    {
      path: '/manga-list', name: 'manga-list', meta: { view: 'list' },
      component: { render: () => [h(LegacyTopNav), h(LegacyMangaList)] },
    },
    { path: '/manga-info', name: 'manga-info', component: MangaDetail },
    {
      path: '/t',
      component: {
        setup() {
          const layout = computed(() => resolveLayout(preferencesStore.shellTheme))
          return () => h(layout.value)
        },
      },
      children: [
        { path: 'tags', name: 't-tag-list', component: ThemeBridge, props: { page: 'tag-list' }, meta: { mobileHeaderActions: true } },
        { path: 'media/:mediaId', name: 't-manga-list', component: ThemeBridge, props: { page: 'manga-list' }, meta: { mobileHeaderActions: 'full' } },
        { path: 'history', name: 't-history', component: ThemeBridge, props: { page: 'history' }, meta: { mobileHeaderActions: 'full' } },
        { path: 'bookmark', name: 't-bookmark', component: ThemeBridge, props: { page: 'bookmark' }, meta: { mobileHeaderActions: 'full' } },
        { path: 'collect', name: 't-collect', component: ThemeBridge, props: { page: 'collect' }, meta: { mobileHeaderActions: 'full' } },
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
  async showMangaRoute(theme: ShellTheme, mobile: boolean, admin = true, mediaId = 1) {
    preferencesStore.setShellTheme(theme)
    config.isMobile = mobile
    useSessionStore().role = admin ? 'admin' : 'user'
    userConfig.order = 'updateTimeDesc'
    if (theme === 'Legacy') {
      config.screenType = mobile ? 'mini' : 'large'
      useBrowseStore().mangaListPage = 1
    }
    await router.push(theme === 'Legacy' ? `/manga-list?mediaId=${mediaId}` : `/t/media/${mediaId}`)
    current.value = 'route'
  },
  async showHistoryRoute(theme: ShellTheme, mobile: boolean) {
    preferencesStore.setShellTheme(theme)
    config.isMobile = mobile
    useSessionStore().role = 'user'
    await router.push('/t/history')
    current.value = 'route'
  },
  async showBookmarkRoute(theme: ShellTheme, mobile: boolean) {
    preferencesStore.setShellTheme(theme)
    config.isMobile = mobile
    useSessionStore().role = 'user'
    await router.push('/t/bookmark')
    current.value = 'route'
  },
  async showCollectRoute(theme: ShellTheme, mobile: boolean) {
    preferencesStore.setShellTheme(theme)
    config.isMobile = mobile
    useSessionStore().role = 'user'
    userConfig.order = 'updateTimeDesc'
    userConfig.chapterOrder = 'number'
    await router.push('/t/collect')
    current.value = 'route'
  },
  async showMangaDetailRoute(theme: ShellTheme, mobile: boolean, admin: boolean) {
    preferencesStore.setShellTheme(theme)
    config.isMobile = mobile
    useSessionStore().role = admin ? 'admin' : 'user'
    userConfig.simpleChapterView = true
    await router.push('/t/manga/2780')
    current.value = 'route'
  },
  backFromDetail() {
    router.back()
  },
})
