import '@/views/dark-shared.css'
import { computed, createApp, h, ref, nextTick, type Component } from 'vue'
import { createRouter, createMemoryHistory, RouterView } from 'vue-router'
import pinia from '@/store/pinia'
import { config, userConfig } from '@/store'
import { preferencesStore, type ShellTheme } from '@/store/preferences'
import i18n from '@/i18n'
import { registerDirectives } from '@/utils/directives'
import MangaCard from '@/views/components/manga-card.vue'
import ChapterItem from '@/views/components/chapter-item.vue'
import CoverSettings from '@/components/cover-compression-settings.vue'
import ReaderSettings from '@/components/reader-compression-settings.vue'
import ReaderQuality from '@/components/reader-quality-select.vue'
import ReaderImage from '@/views/components/reader-image.vue'
import { estimateCompressionSize } from '@/utils/compression-estimate'
import { applyCoverCompressionConfig, coverCompression } from '@/utils/cover-compression'
import { applyReaderCompressionConfig } from '@/utils/reader-image-quality'
import { resolveLayout } from '@/views/resolver'
import ThemeBridge from '@/views/bridge.vue'
import { useDarkUi } from '@/views/composables/use-dark-ui'

const fixtureManga = { mangaId: 1, mangaName: 'Shared manga', mangaCover: 'manga.webp', updateTime: '2025-01-01' }
const fixtureChapter = { chapterId: 1, chapterName: 'Shared chapter', chapterCover: 'chapter.webp', updateTime: '2025-02-01' }
const Library = {
  render: () => h('div', { class: 'test-library' }, [
    h(MangaCard, { item: { ...fixtureManga, updateTime: new Date(fixtureManga.updateTime).toLocaleString() } }),
    h(ChapterItem, { item: { ...fixtureChapter, updateTime: new Date(fixtureChapter.updateTime).toLocaleString() } }),
  ]),
}
const pages: Record<string, Component> = {
  library: Library,
  coverSettings: CoverSettings,
  readerAdmin: ReaderSettings,
  reader: { render: () => h('div', [h(ReaderQuality), h(ReaderImage, { file: 'chapter-page.png', lazy: false })]) },
  readerPreferences: { render: () => h('div', [h(ReaderQuality, { preference: true }), h(ReaderImage, { file: 'chapter-page.png', lazy: false })]) },
  management: RouterView,
}
const current = ref('library')
const managementSections = [
  'users', 'media', 'manga', 'chapters', 'paths', 'storage-roots', 'bookmarks', 'tags',
  'compress', 'jobs', 'system-tools', 'sync', 'share', 'p2p', 'server', 'wiki',
]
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
        { path: 'manage', name: 't-manage', component: ThemeBridge, props: { page: 'manage' } },
        ...managementSections.map(section => ({
          path: 'manage/' + section, name: 't-manage-' + section,
          component: ThemeBridge, props: { page: 'manage-' + section },
        })),
      ],
    },
  ],
})
const app = createApp({
  setup() {
    useDarkUi()
    return () => h(pages[current.value], { key: current.value })
  },
})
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
  showServerReaderProfile(defaultProfile: string, enabled: number, customWidth: number, customQuality: number) {
    applyReaderCompressionConfig({ defaultProfile, enabled, customWidth, customQuality })
  },
  async showManagement(theme: ShellTheme, section: string, mobile: boolean, dark = true, keepThemeDColor = false) {
    preferencesStore.setShellTheme(theme)
    preferencesStore.setColorTheme(dark ? 'dark' : 'light')
    if (!keepThemeDColor) preferencesStore.setThemeDColor(dark ? 'dark' : 'blue')
    config.isMobile = mobile
    await router.push(section ? '/manage/' + section : '/manage')
    current.value = 'management'
  },
  estimateCompressionSize,
  bumpCoverEpoch() {
    if (coverCompression.value) {
      applyCoverCompressionConfig({ ...coverCompression.value, cacheEpoch: coverCompression.value.cacheEpoch + 1 })
    }
  },
})
