<template>
  <div class="tm-tag-list-page">
    <Teleport :to="mobileHeaderActions" :disabled="!mobileHeaderActions">
      <div class="tm-tag-list-head" :class="{ 'tm-tag-list-head--mobile': mobileHeaderActions }">
        <h1 v-if="!mobileHeaderActions">标签</h1>
        <span v-if="tags.length" class="tm-tag-list-count" :title="`共 ${tags.length} 个标签`">
          {{ mobileHeaderActions ? `${tags.length}个标签` : `共 ${tags.length} 个标签` }}
        </span>
        <el-switch
          v-if="tags.length"
          class="tm-tag-list-match"
          :model-value="matchMode === 'intersection'"
          :width="mobileHeaderActions ? 50 : 52"
          inline-prompt
          inactive-text="并集"
          active-text="交集"
          aria-label="匹配全部所选标签"
          @change="toggleMatchMode"
        />
        <el-switch
          v-if="tags.length"
          v-model="listState.sortTagsByHeat"
          class="tm-tag-list-sort"
          :width="mobileHeaderActions ? 50 : 52"
          inline-prompt
          inactive-text="数量"
          active-text="热度"
          aria-label="按标签热度排序"
        />
        <button
          v-if="isAdmin"
          class="tm-tag-list-create-button"
          type="button"
          title="新增标签"
          aria-label="新增标签"
          @click="openCreate"
        >
          {{ mobileHeaderActions ? '+' : '+ 新增标签' }}
        </button>
      </div>
    </Teleport>

    <div ref="headerRef" class="tm-tag-list-header">
      <div v-if="tags.length" class="tm-tag-list-filter" :class="{ 'tm-tag-list-filter--compact': mobileHeaderActions }">
        <TagFilterBar :tags="displayedTags" :model-value="selectedTagIds" @update:model-value="changeTags" />
      </div>
      <div class="tm-tag-list-result-head" v-if="selectedTagIds.length">
        <span>筛选结果 ({{ total }})</span>
        <SortSelector :model-value="orderBy" model="manga" @update:model-value="changeOrder" />
      </div>
    </div>

    <div class="tm-tag-list-results">
      <BatchToolbar
        v-if="selectedTagIds.length"
        :batch="batch"
        kind="manga"
        :rows="mangaList"
        :scope="`${matchMode}:${tagIds}`"
        :disabled="loading"
        :refresh="refreshBatch"
      />
      <div v-if="tagsReady" ref="gridRef" class="tm-tag-list-grid">
        <MangaCard
          v-for="item in visibleManga" v-batch-item="batch.item('manga', item)"
          :key="item.mangaId"
          :item="item"
          :variant="cardVariant"
          @click="goManga(item)"
          @contextmenu="onContextmenu(item)"
        />
      </div>

      <ListSkeleton v-if="selectedTagIds.length && loading" />
      <div class="tm-tag-list-empty" v-if="selectedTagIds.length && !loading && mangaList.length === 0">
        暂无符合筛选条件的漫画
      </div>
      <MediaPager
        v-if="selectedTagIds.length && !loading && total > 0"
        :page="page" :page-size="pageSize" :count="total" :page-size-config="pageSizes"
        @page-change="pageChange"
      />
    </div>

    <!-- 空标签状态 -->
    <div class="tm-tag-list-empty" v-if="tagsReady && tags.length === 0">
      {{ isAdmin ? '暂无标签，点击右上角新增标签' : '暂无标签' }}
    </div>

    <!-- 新增标签弹框（仅管理员） -->
    <div
      v-if="isAdmin && createDialogVisible"
      class="tm-tag-create-overlay"
      @click.self="closeCreate"
    >
      <form class="tm-tag-create-dialog" @submit.prevent="createTag">
        <div class="tm-tag-create-head">
          <h2>新增标签</h2>
          <button type="button" class="tm-tag-create-close" aria-label="关闭" @click="closeCreate">
            ×
          </button>
        </div>
        <div class="tm-tag-create-body">
          <label class="tm-tag-create-field">
            <span>标签名称</span>
            <input
              ref="tagNameInput"
              v-model="createForm.tagName"
              type="text"
              maxlength="100"
              autocomplete="off"
              placeholder="请输入标签名称"
            />
          </label>
          <label class="tm-tag-create-field">
            <span>标签颜色</span>
            <div class="tm-tag-create-color-row">
              <input v-model="createForm.tagColor" type="color" aria-label="标签颜色" />
              <code>{{ createForm.tagColor }}</code>
            </div>
          </label>
          <label class="tm-tag-create-field">
            <span>描述</span>
            <textarea
              v-model="createForm.description"
              rows="3"
              maxlength="500"
              placeholder="选填"
            />
          </label>
        </div>
        <div class="tm-tag-create-foot">
          <button type="button" class="tm-tag-create-cancel" @click="closeCreate">取消</button>
          <button
            type="submit"
            class="tm-tag-create-submit"
            :disabled="creating || !createForm.tagName.trim()"
          >
            {{ creating ? '创建中…' : '确认新增' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script lang="ts" setup>
import BatchToolbar from '@/themes/components/batch-toolbar.vue'
import { refreshBatchPage, useBatchSelection } from '@/themes/composables/use-batch-selection'
import { ref, onBeforeUnmount, onMounted, computed, inject, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import tagApi, { type TagListItem } from '@/api/tag'
import ListSkeleton from '@/components/list-skeleton.vue'
import MediaPager from '@/components/media-pager.vue'
import { useListPage } from '@/themes/composables/use-list-page'
import { mobileHeaderActionsKey } from '@/themes/composables/use-mobile-header-actions'
import { themeListKeys, useThemeListStateStore } from '@/themes/stores/list-state'
import TagFilterBar from '@/themes/components/tag-filter-bar.vue'
import MangaCard from '@/themes/components/manga-card.vue'
import SortSelector from '@/themes/components/sort-selector.vue'
import { themeState } from '@/themes/store'
import { useThemeToast } from '@/themes/composables/use-theme-toast'
import { openThemeActionSheet } from '@/themes/context-menu'
import { useSessionStore } from '@/store/session'
import { invalidateTagCache } from '@/themes/components/composables/use-tag-picker'
import type { TagItem } from '@/themes/components/tag-filter-bar.vue'

const router = useRouter()
const listState = useThemeListStateStore()
const mobileHeaderActions = inject(mobileHeaderActionsKey, null)

const tags = ref<TagListItem[]>([])
const displayedTags = computed<TagItem[]>(() => {
  const byHeat = listState.sortTagsByHeat
  const sorted = byHeat
    ? [...tags.value].sort((a, b) => (b.readCount ?? 0) - (a.readCount ?? 0) || a.tagId - b.tagId)
    : tags.value
  return sorted.map(({ tagId, tagName, tagColor, mangaCount, readCount }) => ({
    tagId,
    tagName,
    tagColor: tagColor || '#6366f1',
    count: byHeat ? readCount : mangaCount,
  }))
})
const tagsReady = ref(false)
const selectedTagIds = computed(() => listState.tagFilter.tagIds)
const orderBy = computed(() => listState.tagFilter.orderBy)
const matchMode = computed(() => listState.tagFilter.match)
const tagIds = computed(() => selectedTagIds.value.join(','))
const gridRef = ref<HTMLElement | null>(null)
const headerRef = ref<HTMLElement | null>(null)
let active = true
let initialTags: Promise<void> | undefined

onMounted(() => {
  initialTags = loadTags().then(() => { if (active) tagsReady.value = true })
})
onBeforeUnmount(() => { active = false })

const { list: mangaList, count: total, page, pageSize, pageSizes, loading, pageChange, load, reset } = useListPage({
  kind: 'manga',
  cacheKey: themeListKeys.route('tag-list'),
  container: gridRef,
  layoutHeader: headerRef,
  useItemEstimate: true,
  immediate: Boolean(selectedTagIds.value.length),
  loader: async ({ page, pageSize }) => {
    // Validate restored IDs before querying, even when the page size is fixed.
    await initialTags
    if (!active || !tagIds.value) return { list: [], count: 0 }
    return tagApi.get_manga_by_tags(tagIds.value, page, pageSize, orderBy.value, matchMode.value)
  },
})

function changeTags(ids: number[]) {
  if (ids.join(',') === tagIds.value) return
  listState.setTagFilter(ids, orderBy.value)
  void reset(true)
}

function changeOrder(order: string) {
  if (order === orderBy.value) return
  listState.setTagFilter(selectedTagIds.value, order)
  void reset()
}

function toggleMatchMode() {
  const nextMode = matchMode.value === 'union' ? 'intersection' : 'union'
  listState.setTagFilter(selectedTagIds.value, orderBy.value, nextMode)
  if (selectedTagIds.value.length) void reset()
}

const visibleManga = computed(() => selectedTagIds.value.length ? mangaList.value : [])
const createDialogVisible = ref(false)
const creating = ref(false)
const tagNameInput = ref<HTMLInputElement | null>(null)
const createForm = ref({ tagName: '', tagColor: '#6366f1', description: '' })
const session = useSessionStore()
const isAdmin = computed(() => session.isAdmin)
const toast = useThemeToast()

const cardVariant = computed(() => {
  // Map theme names to MangaCard variant
  const map: Record<string, 'A' | 'B' | 'D'> = { A: 'A', B: 'B', D: 'D', Legacy: 'A' }
  return map[themeState.current] || 'A'
})

async function loadTags() {
  try {
    const list = await tagApi.get_nopage(true)
    if (!active || !Array.isArray(list)) return false
    tags.value = list
    const available = new Set(tags.value.map(tag => tag.tagId))
    const validIds = selectedTagIds.value.filter(id => available.has(id))
    if (validIds.length === selectedTagIds.value.length) return false
    listState.setTagFilter(validIds, orderBy.value)
    return true
  } catch {
    return false
  }
}

async function openCreate() {
  if (!isAdmin.value) return
  createForm.value = { tagName: '', tagColor: '#6366f1', description: '' }
  createDialogVisible.value = true
  await nextTick()
  tagNameInput.value?.focus()
}

function closeCreate() {
  if (creating.value) return
  createDialogVisible.value = false
}

async function createTag() {
  if (!isAdmin.value || creating.value) return
  const tagName = createForm.value.tagName.trim()
  if (!tagName) return

  creating.value = true
  try {
    await tagApi.add(tagName, createForm.value.tagColor, createForm.value.description.trim())
    invalidateTagCache()
    createDialogVisible.value = false
    if (await loadTags()) await load()
    toast.success('标签新增成功')
  } catch (error: any) {
    toast.error(error?.response?.data?.message || error?.message || '标签新增失败')
  } finally {
    creating.value = false
  }
}

function goManga(item: any) {
  router.push(`/t/manga/${item.mangaId}`)
}

function onContextmenu(item: any) {
  openThemeActionSheet('manga', item)
}

const batch = useBatchSelection()

function refreshBatch() {
  return refreshBatchPage(pageChange, page.value, () => Math.ceil(total.value / pageSize.value))
}
</script>

<style scoped>
.tm-tag-list-page {
  padding: 2.4rem;
  max-width: 140rem;
  margin: 0 auto;
}

.tm-tag-list-head {
  display: flex;
  align-items: baseline;
  gap: 1.2rem;
  margin-bottom: 2rem;
}

.tm-tag-list-head h1 {
  font-size: 2.2rem;
  font-weight: 700;
  margin: 0;
  color: var(--sd-text, #1f2937);
}

.tm-tag-list-count {
  font-size: 1.3rem;
  color: var(--sd-text-secondary, #9ca3af);
}

.tm-tag-list-match,
.tm-tag-list-sort {
  align-self: center;
  flex-shrink: 0;
  --el-switch-on-color: var(--sd-primary, #2563eb);
  --el-switch-off-color: #6b7280;
  --el-color-primary: var(--sd-primary, #2563eb);
}

.tm-tag-list-create-button {
  margin-left: auto;
  padding: 0.8rem 1.5rem;
  border: 0;
  border-radius: 0.8rem;
  background: var(--sd-primary, #2563eb);
  color: #fff;
  font-size: 1.3rem;
  font-weight: 600;
  cursor: pointer;
  transition: filter 0.15s;
}

.tm-tag-list-create-button:hover {
  filter: brightness(0.92);
}

.tm-tag-list-head--mobile {
  align-items: center;
  gap: 0.4rem;
  margin: 0;
  white-space: nowrap;
}

.tm-tag-list-head--mobile .tm-tag-list-count {
  color: var(--sd-text-secondary, var(--sa-text-3, var(--sb-text-3, #64748b)));
  font-size: 1.2rem;
}

.tm-tag-list-head--mobile .tm-tag-list-create-button {
  flex-shrink: 0;
  width: 3.6rem;
  height: 3.6rem;
  margin-left: 0;
  padding: 0;
  border: 1px solid var(--sd-border, var(--sa-border, var(--sb-border, #e5e7eb)));
  background: transparent;
  color: inherit;
  font-size: 2.2rem;
  line-height: 1;
}

.tm-tag-list-filter {
  margin-bottom: 2.4rem;
}

.tm-tag-list-filter--compact :deep(.tm-tag-filter-bar__chips) {
  gap: 0.6rem;
}

.tm-tag-list-filter--compact :deep(.tm-tag-chip) {
  box-sizing: border-box;
  min-height: 3rem;
  padding: 0.35rem 0.8rem;
  gap: 0.4rem;
  font-size: 1.2rem;
}

.tm-tag-list-filter--compact :deep(.tm-tag-chip__count) {
  font-size: 1.1rem;
}

.tm-tag-list-result-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1.6rem;
  font-size: 1.4rem;
  color: var(--sd-text, #374151);
}

.tm-tag-list-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  gap: 1.6rem;
  row-gap: 1.2rem;
}

.tm-tag-list-empty {
  text-align: center;
  padding: 6rem 2rem;
  color: var(--sd-text-secondary, #9ca3af);
  font-size: 1.4rem;
}

.tm-tag-create-overlay {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.6rem;
  background: rgb(0 0 0 / 45%);
}

.tm-tag-create-dialog {
  width: min(46rem, 100%);
  overflow: hidden;
  border: 1px solid var(--sd-border, #e5e7eb);
  border-radius: 1.4rem;
  background: var(--sd-bg2, #fff);
  color: var(--sd-text, #1f2937);
  box-shadow: 0 1.6rem 4rem rgb(0 0 0 / 20%);
}

.tm-tag-create-head,
.tm-tag-create-foot {
  display: flex;
  align-items: center;
  padding: 1.5rem 1.8rem;
}

.tm-tag-create-head {
  justify-content: space-between;
  border-bottom: 1px solid var(--sd-border, #e5e7eb);
}

.tm-tag-create-head h2 {
  margin: 0;
  font-size: 1.7rem;
}

.tm-tag-create-close {
  border: 0;
  background: transparent;
  color: var(--sd-text-secondary, #9ca3af);
  font-size: 2.4rem;
  line-height: 1;
  cursor: pointer;
}

.tm-tag-create-body {
  display: flex;
  flex-direction: column;
  gap: 1.6rem;
  padding: 1.8rem;
}

.tm-tag-create-field {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  font-size: 1.3rem;
  font-weight: 600;
}

.tm-tag-create-field input[type='text'],
.tm-tag-create-field textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 0.9rem 1.1rem;
  border: 1px solid var(--sd-border, #d1d5db);
  border-radius: 0.8rem;
  outline: none;
  background: var(--sd-bg, #fff);
  color: var(--sd-text, #1f2937);
  font: inherit;
  font-weight: 400;
  resize: vertical;
}

.tm-tag-create-field input:focus,
.tm-tag-create-field textarea:focus {
  border-color: var(--sd-primary, #2563eb);
}

.tm-tag-create-color-row {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.tm-tag-create-color-row input {
  width: 5rem;
  height: 3.6rem;
  padding: 0.2rem;
  border: 1px solid var(--sd-border, #d1d5db);
  border-radius: 0.7rem;
  background: transparent;
  cursor: pointer;
}

.tm-tag-create-color-row code {
  color: var(--sd-text-secondary, #6b7280);
  font-size: 1.2rem;
}

.tm-tag-create-foot {
  justify-content: flex-end;
  gap: 0.8rem;
  border-top: 1px solid var(--sd-border, #e5e7eb);
}

.tm-tag-create-cancel,
.tm-tag-create-submit {
  padding: 0.8rem 1.4rem;
  border-radius: 0.8rem;
  font-size: 1.3rem;
  cursor: pointer;
}

.tm-tag-create-cancel {
  border: 1px solid var(--sd-border, #d1d5db);
  background: transparent;
  color: var(--sd-text, #374151);
}

.tm-tag-create-submit {
  border: 0;
  background: var(--sd-primary, #2563eb);
  color: #fff;
  font-weight: 600;
}

.tm-tag-create-submit:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

@media (max-width: 76.8rem) {
  .tm-tag-list-page {
    padding: 1.6rem;
  }
  .tm-tag-list-grid {
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: 1.2rem;
  }
}
</style>
