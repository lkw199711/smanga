import { computed, createApp, h } from 'vue'
import { createRouter, createMemoryHistory, RouterView, useRoute } from 'vue-router'
import pinia from '@/store/pinia'
import { config, userConfig } from '@/store'
import { preferencesStore, type ShellTheme } from '@/store/preferences'
import { useSessionStore } from '@/store/session'
import useSearchStore from '@/store/search'
import i18n from '@/i18n'
import { registerDirectives } from '@/utils/directives'
import LegacySearch from '@/views/search/index.vue'
import LegacyTopNav from '@/layout/components/top-nav.vue'
import { resolveLayout } from '@/themes/resolver'
import ThemeBridge from '@/themes/bridge.vue'

const Idle = { render: () => h('div', { id: 'search-test-ready' }) }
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
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', name: 'fixture', component: Idle },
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
        { path: 'search', name: 't-search', component: ThemeBridge, props: { page: 'search' }, meta: { mobileHeaderActions: 'full' } },
        { path: 'manga/:mangaId', name: 't-manga-info', component: MangaDetail },
      ],
    },
  ],
})
const app = createApp(() => h(RouterView))
app.use(pinia).use(i18n).use(router)
registerDirectives(app)

await router.isReady()
app.mount('#app')
Object.assign(window, {
  async showSearchRoute(theme: ShellTheme, q: string, mobile: boolean) {
    preferencesStore.setShellTheme(theme)
    preferencesStore.mangaPageSize = 0
    preferencesStore.chapterPageSize = 0
    config.isMobile = mobile
    config.screenType = mobile ? 'small' : 'large'
    userConfig.openNewTab = false
    if (theme === 'Legacy') useSearchStore().submitSearch(q, 'manga')
    await router.push(theme === 'Legacy' ? '/search' : { name: 't-search', query: { q } })
  },
  changeSearchKeyword(q: string) {
    return router.push({ name: 't-search', query: { q } })
  },
  changeMangaSearchOrder(order: string) {
    userConfig.order = order
  },
  setSearchAdmin(admin: boolean) {
    useSessionStore().role = admin ? 'admin' : 'user'
  },
  backFromDetail() {
    router.back()
  },
})
