import { createApp, h, ref, nextTick, type Component } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import pinia from '@/store/pinia'
import { userConfig } from '@/store'
import useBrowseStore from '@/store/browse'
import useCollectStore from '@/views/collect/collect-store'
import i18n from '@/i18n'
import { registerDirectives } from '@/utils/directives'
import TagList from '@/themes/pages/tag-list.vue'
import CollectA from '@/themes/theme-a/pages/collect.vue'
import CollectB from '@/themes/theme-b/pages/collect.vue'
import CollectD from '@/themes/theme-d/pages/collect.vue'
import LegacyCollect from '@/views/collect/index.vue'
import LegacyTagList from '@/views/tag-list/index.vue'
import MangaCard from '@/themes/components/manga-card.vue'
import ChapterItem from '@/themes/components/chapter-item.vue'

const fixtureManga = { mangaId: 1, mangaName: 'Shared manga', mangaCover: 'manga.webp', updateTime: '2025-01-01' }
const fixtureChapter = { chapterId: 1, chapterName: 'Shared chapter', chapterCover: 'chapter.webp', updateTime: '2025-02-01' }
const Library = {
  render: () => h('div', { class: 'test-library' }, [
    h(MangaCard, { item: { ...fixtureManga, updateTime: new Date(fixtureManga.updateTime).toLocaleString() } }),
    h(ChapterItem, { item: { ...fixtureChapter, updateTime: new Date(fixtureChapter.updateTime).toLocaleString() } }),
  ]),
}
const pages: Record<string, Component> = {
  tags: TagList, a: CollectA, b: CollectB, d: CollectD, library: Library,
  legacy: LegacyCollect, legacyTags: LegacyTagList,
}
const current = ref('library')
const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/', name: 'fixture', component: Library }],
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
})
