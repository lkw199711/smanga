import { computed, createApp, h, ref, nextTick, type Component } from 'vue'
import { createRouter, createMemoryHistory, RouterView, useRoute } from 'vue-router'
import pinia from '@/store/pinia'
import { config, userConfig } from '@/store'
import userApi from '@/api/account'
import { useSessionStore } from '@/store/session'
import { preferencesStore, type ShellTheme } from '@/store/preferences'
import i18n from '@/i18n'
import { registerDirectives } from '@/utils/directives'
import { normalizeTagMatchMode, normalizeUserConfigPayload } from '@/utils/user-config'
import MangaCard from '@/views/components/manga-card.vue'
import ChapterItem from '@/views/components/chapter-item.vue'
import { resolveLayout } from '@/views/resolver'
import ThemeBridge from '@/views/bridge.vue'
import LegacyMangaInfoBridge from '@/views/legacy-manga-info-bridge.vue'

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
      'data-manga-id': route.params.mangaId,
    }, 'Manga detail')
  },
}
const pages: Record<string, Component> = {
  library: Library,
  route: RouterView,
}
const current = ref('library')
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/fixture', name: 'fixture', component: Library },

    {
      path: '/',
      component: {
        setup() {
          const layout = computed(() => resolveLayout(preferencesStore.shellTheme))
          return () => h(layout.value)
        },
      },
      children: [
        { path: '', redirect: { name: 'fixture' } },
        { path: 'tags', name: 't-tag-list', component: ThemeBridge, props: { page: 'tag-list' }, meta: { mobileHeaderActions: true } },
        { path: 'media/:mediaId', name: 't-manga-list', component: ThemeBridge, props: { page: 'manga-list' }, meta: { mobileHeaderActions: 'full' } },
        { path: 'setting/user', name: 't-user-setting', component: ThemeBridge, props: { page: 'user-setting' } },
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
const savedConfig = normalizeUserConfigPayload(await userApi.get_user_config())
userConfig.tagFilterMatchMode = normalizeTagMatchMode(savedConfig?.userConfig.tagFilterMatchMode)
app.mount('#app')
Object.assign(window, {
  async showPage(name: string) {
    current.value = name
    await nextTick()
    const scroll = document.querySelector('#scroll')
    if (scroll) scroll.scrollTop = 0
  },
  async showTagRoute(theme: ShellTheme, mobile: boolean) {
    preferencesStore.setShellTheme(theme)
    config.isMobile = mobile
    userConfig.openNewTab = false
    await router.push('/tags')
    current.value = 'route'
  },
  async showMangaRoute(theme: ShellTheme, mobile: boolean, admin = true, mediaId = 1) {
    preferencesStore.setShellTheme(theme)
    config.isMobile = mobile
    useSessionStore().role = admin ? 'admin' : 'user'
    userConfig.order = 'updateTimeDesc'
    await router.push(`/media/${mediaId}`)
    current.value = 'route'
  },
  async showUserSettings() {
    await router.push({ name: 't-user-setting' })
    current.value = 'route'
  },
  async signOut() {
    await router.push({ name: 'fixture' })
    useSessionStore().logout()
  },
  async showHistoryRoute(theme: ShellTheme, mobile: boolean) {
    preferencesStore.setShellTheme(theme)
    config.isMobile = mobile
    useSessionStore().role = 'user'
    await router.push('/history')
    current.value = 'route'
  },
  async showBookmarkRoute(theme: ShellTheme, mobile: boolean) {
    preferencesStore.setShellTheme(theme)
    config.isMobile = mobile
    useSessionStore().role = 'user'
    await router.push('/bookmark')
    current.value = 'route'
  },
  async showCollectRoute(theme: ShellTheme, mobile: boolean) {
    preferencesStore.setShellTheme(theme)
    config.isMobile = mobile
    useSessionStore().role = 'user'
    userConfig.order = 'updateTimeDesc'
    userConfig.chapterOrder = 'number'
    await router.push('/collect')
    current.value = 'route'
  },
  async showMangaDetailRoute(theme: ShellTheme, mobile: boolean, admin: boolean) {
    preferencesStore.setShellTheme(theme)
    config.isMobile = mobile
    useSessionStore().role = admin ? 'admin' : 'user'
    userConfig.simpleChapterView = true
    await router.push('/manga/2780')
    current.value = 'route'
  },
  backFromDetail() {
    router.back()
  },
})
