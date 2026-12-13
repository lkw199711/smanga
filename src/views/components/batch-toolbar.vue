<template>
  <div
    v-if="allowed && (batch.active.value || rows.length)"
    ref="toolbarRef"
    :class="hasPanel ? 'batch-toolbar-trigger' : ['batch-toolbar', { 'is-touch': config.isMobile }]"
  >
    <Teleport v-if="!hasPanel || selectionTarget" :to="selectionTarget" :disabled="!hasPanel">
      <div v-if="hasPanel || batch.active.value" class="batch-toolbar-selection">
        <span class="batch-toolbar-count" aria-live="polite">已选 {{ count }}<span class="batch-toolbar-count-unit"> 项</span></span>
        <button type="button" :class="actionClass" :aria-label="allPage ? '取消全选当前页' : '全选当前页'"
          :disabled="batch.locked.value || !pageIds.length" @click="batch.selectPage(kind, rows)">
          {{ selectPageLabel }}
        </button>
        <button type="button" :class="actionClass" :disabled="batch.locked.value || !count" @click="batch.selected.clear()">清空</button>
        <button type="button" class="batch-toolbar-marquee" :class="actionClass" :disabled="batch.locked.value || disabled || !rows.length" :aria-pressed="marquee.armed.value"
          :aria-label="marquee.armed.value ? '退出框选' : '框选'"
          :title="marquee.armed.value ? '退出框选，恢复滑动' : '在页面中拖出矩形，切换范围内项目的选中状态'" @click="marquee.toggle()">
          {{ !hasPanel && marquee.armed.value ? '退出框选' : '框选' }}
        </button>
        <span v-if="!hasPanel && marquee.armed.value" class="batch-toolbar-hint">拖动切换范围内的选中状态</span>
      </div>
    </Teleport>
    <Teleport v-if="!hasPanel || panelTarget" :to="panelTarget" :disabled="!hasPanel">
      <div v-if="batch.active.value" class="batch-toolbar-inline" :class="{
        'batch-toolbar-panel': hasPanel,
        'batch-toolbar-panel--manga': hasPanel && isManga,
      }">
        <button v-if="isManga" type="button" :class="actionClass" :disabled="actionsDisabled" @click="openTags">{{ hasPanel ? '修改标签' : '批量修改标签' }}</button>
        <button v-if="isManga" type="button" :class="actionClass" :disabled="disabled || actionsDisabled" @click="refreshMetadata">{{ refreshMetaLabel }}</button>
        <button v-if="isManga" type="button" :class="actionClass" :disabled="disabled || actionsDisabled" @click="queueMetadataRefresh">后台刷新元数据</button>
        <button v-if="readTarget" type="button" :class="[actionClass, { 'batch-read-compact': config.isMobile }]"
          :aria-label="$t('option.markAsRead')" :title="$t('option.markAsRead')"
          :disabled="readDisabled" @click="markSelectedRead">
          <span class="batch-read-label">{{ $t('option.markAsRead') }}</span>
          <span class="batch-read-short">{{ $t('option.markAsReadShort') }}</span>
        </button>
        <button type="button" :class="hasPanel ? [actionClass, 'list-page-action--danger'] : 'batch-toolbar-danger'" :disabled="actionsDisabled" @click="openDelete">{{ hasPanel && kind !== 'collect' ? deleteVerb : deleteLabel }}</button>
      </div>
    </Teleport>
    <button type="button" :class="[triggerClass || actionClass, { 'is-open': triggerClass && batch.active.value }]"
      :aria-label="modeLabel" :title="modeLabel" :aria-pressed="batch.active.value"
      :disabled="batch.locked.value || (!batch.active.value && disabled)" @click="toggleMode">
      <el-icon v-if="hasPanel" aria-hidden="true"><Close v-if="batch.active.value" /><Finished v-else /></el-icon>
      <span :class="{ 'batch-toolbar-exit-label': hasPanel && batch.active.value }">{{ modeLabel }}</span>
    </button>
  </div>

  <Teleport to="body">
    <div v-if="!hasPanel && allowed && batch.active.value" class="batch-toolbar-fixed" :class="{ 'is-touch': config.isMobile, 'is-dark': isDarkMode }">
      <span class="batch-toolbar-count">已选 {{ count }} 项</span>
      <button type="button" class="batch-toolbar-marquee" :disabled="batch.locked.value || disabled || !rows.length" :aria-pressed="marquee.armed.value"
        :title="marquee.armed.value ? '退出框选，恢复滑动' : '在页面中拖出矩形，切换范围内项目的选中状态'"
        @click="marquee.toggle()">{{ marquee.armed.value ? '退出框选' : '框选' }}</button>
      <button v-if="isManga" type="button" :disabled="actionsDisabled" @click="openTags">修改标签</button>
      <button v-if="isManga" type="button" :disabled="disabled || actionsDisabled" @click="refreshMetadata">{{ refreshMetaLabel }}</button>
      <button v-if="isManga" type="button" :disabled="disabled || actionsDisabled" @click="queueMetadataRefresh">后台刷新元数据</button>
      <button v-if="readTarget" type="button" class="batch-read-compact"
        :aria-label="$t('option.markAsRead')" :title="$t('option.markAsRead')"
        :disabled="readDisabled" @click="markSelectedRead">
        <span class="batch-read-label">{{ $t('option.markAsRead') }}</span>
        <span class="batch-read-short">{{ $t('option.markAsReadShort') }}</span>
      </button>
      <button type="button" class="batch-toolbar-danger" :disabled="actionsDisabled" @click="openDelete">{{ isLibraryItem ? '删除' : deleteLabel }}</button>
    </div>
  </Teleport>

  <BatchTagDialog v-if="isManga" v-model="tagOpen" target="manga" :ids="ids" @applied="onTagsApplied" />
  <el-dialog v-model="deleteOpen" :title="deleteLabel" width="min(48rem, 92vw)" append-to-body
    :close-on-click-modal="false" :close-on-press-escape="!submitting" :show-close="!submitting">
    <p v-if="isLibraryItem">
      {{ physicalStep ? `将永久删除 ${count} ${targetLabel}的源文件，请再次确认。` : `已选 ${count} ${targetLabel}，请选择删除方式。` }}
    </p>
    <p v-else>{{ `确定${deleteVerb}选中的 ${count} ${targetLabel}吗？` }}</p>
    <fieldset v-if="isLibraryItem && !physicalStep" class="batch-delete-options" :disabled="submitting">
      <label><input v-model="deleteFile" type="radio" :value="false" /> 移除记录，保留源文件</label>
      <label><input v-model="deleteFile" type="radio" :value="true" /> 同时删除源文件</label>
      <small v-if="!deleteFile">如果源文件仍在扫描目录里，重新扫描时可能再次导入。</small>
      <small v-if="deleteFile">云媒体库及受存储限制的文件由删除任务校验。</small>
    </fieldset>
    <template #footer>
      <el-button :disabled="submitting" @click="deleteOpen = false">取消</el-button>
      <el-button type="danger" :loading="submitting" :disabled="!count" @click="submitDelete">
        {{ physicalStep ? '确认永久删除' : deleteFile && isLibraryItem ? '下一步' : '确认' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'
import { ElIcon, ElMessage } from 'element-plus'
import { Close, Finished } from '@element-plus/icons-vue'
import { deleteBatch, markBatchRead, queueBatchMetadataRefresh, type BatchReadTarget } from '@/api/batch'
import mangaApi from '@/api/manga'
import { config } from '@/store'
import { useSessionStore } from '@/store/session'
import { useThemeUiStore } from '@/store/theme-ui'
import { batchError, batchRowId, refreshBatchList, type BatchKind, type BatchRow, type BatchSelection } from '@/views/composables/use-batch-selection'
import { useBatchMarquee } from '@/views/composables/use-batch-marquee'
import { useColorTheme } from '@/views/composables/use-color-theme'
import BatchTagDialog from './batch-tag-dialog.vue'
import { showThemeConfirm } from './theme-alert'
import './list-page-actions.css'

const props = defineProps<{
  batch: BatchSelection
  kind: BatchKind
  collectionType?: BatchReadTarget
  rows: BatchRow[]
  scope?: string | number
  disabled?: boolean
  ownerMangaId?: number
  selectionTarget?: HTMLElement | null
  panelTarget?: HTMLElement | null
  triggerClass?: string
  refresh: () => unknown | Promise<unknown>
}>()
const emit = defineEmits<{ toggle: [] }>()
const hasPanel = computed(() => props.panelTarget !== undefined)
const actionClass = computed(() => hasPanel.value ? 'list-page-action' : undefined)
const { isDarkMode } = useColorTheme()
const session = useSessionStore()
const themeUi = useThemeUiStore()
const toolbarRef = ref<HTMLElement | null>(null)
const marquee = useBatchMarquee({
  batch: props.batch,
  kind: () => props.kind,
  rows: () => props.rows,
  disabled: () => !!props.disabled,
  toolbar: () => toolbarRef.value,
})
const labels = {
  manga: ['批量删除', '部漫画', '删除'],
  chapter: ['批量删除', '个章节', '删除'],
  collect: ['取消收藏', '项收藏', '取消'],
  history: ['清除历史', '项阅读历史', '清除'],
  bookmark: ['删除书签', '个书签', '删除'],
  media: ['批量停用', '个媒体库', '停用'],
} as const
const isLibraryItem = computed(() => props.kind === 'manga' || props.kind === 'chapter')
const isManga = computed(() => props.kind === 'manga')
const allowed = computed(() => !(isLibraryItem.value || props.kind === 'media') || session.isAdmin)
const count = computed(() => props.batch.selected.size)
const ids = computed(() => [...props.batch.selected.keys()])
const pageIds = computed(() => props.disabled ? [] : props.rows.map((row) => batchRowId(props.kind, row)).filter(Boolean))
const allPage = computed(() => pageIds.value.length > 0 && pageIds.value.every((id) => props.batch.selected.has(id)))
const selectPageLabel = computed(() => hasPanel.value
  ? (allPage.value ? '取消本页' : '全选本页')
  : (allPage.value ? '取消全选当前页' : '全选当前页'))
const modeLabel = computed(() => props.batch.active.value ? '退出' : '多选')
const actionsDisabled = computed(() => !count.value || props.batch.locked.value)
const readTarget = computed<BatchReadTarget | undefined>(() => {
  if (props.kind === 'media') return undefined
  if (props.kind === 'collect') return props.collectionType
  return props.kind === 'manga' ? 'manga' : 'chapter'
})
const readEntries = computed(() => {
  const target = readTarget.value
  if (!target) return []
  return [...props.batch.selected].flatMap(([selectionId, row]) => {
    const targetId = batchRowId(target, row)
    return targetId && !(target === 'chapter' && Number(row.latest?.finish) > 0)
      ? [{ selectionId, targetId }]
      : []
  })
})
const readDisabled = computed(() => props.disabled || actionsDisabled.value || !readEntries.value.length)
const deleteLabel = computed(() => labels[props.kind][0])
const targetLabel = computed(() => labels[props.kind][1])
const deleteVerb = computed(() => labels[props.kind][2])
const tagOpen = ref(false)
const deleteOpen = ref(false)
const deleteFile = ref(false)
const physicalStep = ref(false)
const submitting = ref(false)
const metaProgress = ref<{ done: number; total: number }>()
const refreshMetaLabel = computed(() => metaProgress.value
  ? `刷新中 ${metaProgress.value.done}/${metaProgress.value.total}`
  : '刷新元数据')
let scopeVersion = 0

function reset() {
  scopeVersion++
  marquee.cancel()
  props.batch.exit()
  tagOpen.value = false
  deleteOpen.value = false
}

watch([() => props.scope, () => props.kind, allowed], reset)
watch([tagOpen, deleteOpen, submitting], ([tags, deletion, saving]) => {
  props.batch.locked.value = tags || deletion || saving
}, { flush: 'sync' })
onBeforeUnmount(reset)
onDeactivated(reset)

function toggleMode() {
  if (props.batch.active.value) props.batch.exit()
  else props.batch.active.value = true
  emit('toggle')
}

function openTags() {
  if (count.value > 1000) {
    ElMessage.warning('一次最多可为 1000 项修改标签，请减少选择数量。')
    return
  }
  tagOpen.value = true
}

function openDelete() {
  deleteFile.value = false
  physicalStep.value = false
  deleteOpen.value = true
}

function onTagsApplied(appliedIds: number[]) {
  for (const id of appliedIds) props.batch.selected.delete(id)
  void refreshBatchList(props.refresh)
}

async function markSelectedRead() {
  const target = readTarget.value
  if (!target || !allowed.value || readDisabled.value) return

  const version = scopeVersion
  const entries = readEntries.value
  const targetIds = [...new Set(entries.map(entry => entry.targetId))]
  const matched = new Set<number>()
  let chapterCount = 0
  let failure = ''
  submitting.value = true
  try {
    for (let start = 0; start < targetIds.length && version === scopeVersion; start += 100) {
      try {
        const result = await markBatchRead(target, targetIds.slice(start, start + 100))
        for (const id of result.matchedIds) matched.add(id)
        chapterCount += result.chapterCount
      } catch (error) {
        failure = batchError(error, '标记失败，请重试')
        break
      }
    }
    if (version !== scopeVersion) return

    for (const { selectionId, targetId } of entries) {
      if (matched.has(targetId)) props.batch.selected.delete(selectionId)
    }
    if (matched.size) {
      if (target === 'chapter') themeUi.notifyChapterReadChanged([...matched].at(-1)!)
      await refreshBatchList(props.refresh)
    }
    if (version !== scopeVersion) return

    const skipped = targetIds.length - matched.size
    if (failure) ElMessage.error(chapterCount ? `已标记 ${chapterCount} 章，${skipped} 项未处理。${failure}` : failure)
    else if (skipped) ElMessage.warning(`已标记 ${chapterCount} 章，${skipped} 项没有可标记的章节`)
    else ElMessage.success(`已将 ${chapterCount} 章标记为已阅读`)
  } finally {
    submitting.value = false
  }
}

async function refreshMetadata() {
  if (!isManga.value || !allowed.value || props.disabled || actionsDisabled.value) return
  const version = scopeVersion
  const entries = [...props.batch.selected.entries()]
  let refreshed = 0
  let firstFailure = ''
  submitting.value = true
  try {
    if (!(await showThemeConfirm(`确定刷新选中的 ${entries.length} 部漫画的元数据吗？`))) return
    if (version !== scopeVersion) return
    metaProgress.value = { done: 0, total: entries.length }

    for (const [id, row] of entries) {
      try {
        const response = await mangaApi.reload_meta(id, { silent: true })
        if (response?.code !== 200) throw new Error(response?.message || '刷新失败')
        if (version !== scopeVersion) return
        props.batch.selected.delete(id)
        refreshed++
      } catch (error) {
        if (version !== scopeVersion) return
        if (!firstFailure) firstFailure = `${row.mangaName || `漫画 #${id}`}：${batchError(error, '刷新失败')}`
      }
      metaProgress.value.done++
    }

    if (refreshed) await refreshBatchList(props.refresh)
    if (version !== scopeVersion) return
    if (firstFailure) {
      ElMessage({
        type: refreshed ? 'warning' : 'error',
        message: `成功 ${refreshed} 部，失败 ${entries.length - refreshed} 部。${firstFailure}`,
      })
    } else {
      ElMessage.success(`已刷新 ${refreshed} 部漫画的元数据`)
    }
  } finally {
    metaProgress.value = undefined
    submitting.value = false
  }
}

async function queueMetadataRefresh() {
  if (!isManga.value || !allowed.value || props.disabled || actionsDisabled.value) return
  const selectedIds = ids.value
  if (selectedIds.length > 1000) {
    ElMessage.warning('一次最多可提交 1000 部漫画，请减少选择数量。')
    return
  }

  const version = scopeVersion
  submitting.value = true
  try {
    const confirmed = await showThemeConfirm(
      `将为选中的 ${selectedIds.length} 部漫画加入后台刷新任务。提交后可以离开页面，在任务管理查看排队和运行情况。`
    )
    if (!confirmed || version !== scopeVersion) return

    const { queuedIds, alreadyQueuedIds, skippedIds } = await queueBatchMetadataRefresh(selectedIds)
    if (version === scopeVersion) {
      for (const id of [...queuedIds, ...alreadyQueuedIds]) props.batch.selected.delete(id)
    }
    const summary = [
      queuedIds.length && `已提交 ${queuedIds.length} 部`,
      alreadyQueuedIds.length && `${alreadyQueuedIds.length} 部已有刷新任务`,
      skippedIds.length && `${skippedIds.length} 部已不存在或不可操作`,
    ].filter(Boolean).join('，')
    ElMessage({
      type: skippedIds.length ? 'warning' : queuedIds.length ? 'success' : 'info',
      message: queuedIds.length || alreadyQueuedIds.length ? `${summary}。可在任务管理查看。` : summary,
    })
  } catch (error) {
    ElMessage.error(batchError(error, '后台刷新任务提交失败'))
  } finally {
    submitting.value = false
  }
}

async function submitDelete() {
  if (submitting.value || !count.value) return
  const removeFiles = deleteFile.value && isLibraryItem.value
  if (removeFiles && !physicalStep.value) {
    physicalStep.value = true
    return
  }
  const version = scopeVersion
  const kind = props.kind
  const queued = isLibraryItem.value
  const entries = [...props.batch.selected.entries()]
  const submitted = new Set<number>()
  let affected = 0
  let errorMessage = ''
  submitting.value = true
  try {
    for (let start = 0; start < entries.length; start += 100) {
      if (version !== scopeVersion) break
      const group = entries.slice(start, start + 100)
      affected += await deleteBatch(kind, group, removeFiles)
      for (const [id] of group) submitted.add(id)
    }
  } catch (error) {
    errorMessage = batchError(error, '提交失败')
  } finally {
    submitting.value = false
    deleteOpen.value = false
  }
  if (version !== scopeVersion) return
  for (const id of submitted) props.batch.selected.delete(id)
  if (affected > 0) {
    ElMessage.success(queued ? `${affected} 项已加入删除队列，可在任务管理查看` : `已处理 ${affected} 条记录`)
  }
  if (errorMessage) ElMessage.error(errorMessage)
  if (affected < submitted.size) ElMessage.warning('部分所选记录已不存在或不可操作。')
  if (submitted.size) await refreshBatchList(props.refresh)
}
</script>

<style>
:where([data-batch-selected]) { position: relative; }
[data-batch-selected] { cursor: pointer; }
[data-batch-selected='true'] { outline: 2px solid var(--el-color-primary, #2563eb); outline-offset: -2px; }
[data-batch-selected]:focus-visible { outline: 2px solid var(--el-color-primary, #2563eb); outline-offset: 2px; }
.batch-item-check {
  position: absolute;
  z-index: 2;
  top: 0.6rem;
  left: 0.6rem;
  display: grid;
  place-items: center;
  width: 2.1rem;
  height: 2.1rem;
  box-sizing: border-box;
  border: 1px solid #94a3b8;
  border-radius: 0.5rem;
  background: #fff;
  color: transparent;
  font: 700 1.45rem/1 sans-serif;
  pointer-events: none;
}
[data-batch-selected='true'] > .batch-item-check {
  background: var(--el-color-primary, #2563eb);
  border-color: transparent;
  color: #fff;
}
.batch-toolbar { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 0.6rem; margin: 0.6rem 0 1rem; }
.batch-toolbar-trigger button:disabled { opacity: 0.5; cursor: default; }
.batch-toolbar-selection, .batch-toolbar-inline, .batch-toolbar-fixed { display: flex; align-items: center; flex-wrap: wrap; gap: 0.6rem; }
.batch-toolbar-selection { margin-inline-end: auto; }
.batch-toolbar-fixed { display: none; }
.batch-toolbar button, .batch-toolbar-fixed button {
  padding: 0.55rem 0.85rem;
  border: 1px solid var(--el-border-color, #d1d5db);
  border-radius: 0.6rem;
  background: var(--el-fill-color-blank, #fff);
  color: var(--el-text-color-primary, #1f2937);
  font: inherit;
  line-height: 1.3;
  cursor: pointer;
}
.batch-toolbar button:disabled, .batch-toolbar-fixed button:disabled { opacity: 0.5; cursor: default; }
.batch-toolbar button.batch-toolbar-marquee[aria-pressed='true'],
.batch-toolbar-fixed button.batch-toolbar-marquee[aria-pressed='true'] {
  border-color: var(--el-color-primary, #2563eb);
  background: var(--el-color-primary-light-9, #eff6ff);
  color: var(--el-color-primary, #2563eb);
}
.batch-toolbar button.batch-toolbar-danger, .batch-toolbar-fixed button.batch-toolbar-danger {
  color: var(--el-color-danger, #b91c1c);
}
.batch-toolbar-count { font-weight: 600; white-space: nowrap; }
.batch-read-short { display: none; }
@media (max-width: 399px) {
  .list-page-panel--mobile .batch-toolbar-panel.batch-toolbar-panel--manga { gap: 0.35rem; }
  .list-page-panel--mobile .batch-toolbar-panel.batch-toolbar-panel--manga .list-page-action {
    padding-inline: 0.3rem;
    font-size: 1.2rem;
  }
  .batch-toolbar-panel--manga .batch-read-compact .batch-read-label { display: none; }
  .batch-toolbar-panel--manga .batch-read-compact .batch-read-short { display: inline; }
}
@media (max-width: 374px) {
  .batch-read-compact .batch-read-label { display: none; }
  .batch-read-compact .batch-read-short { display: inline; }
}
.batch-toolbar-hint { color: var(--el-text-color-secondary, #64748b); font-size: 0.85em; }
.batch-delete-options { display: grid; gap: 0.8rem; margin-top: 1rem; }
.batch-toolbar.is-touch .batch-toolbar-inline, .batch-toolbar.is-touch .batch-toolbar-count { display: none; }
.batch-toolbar-fixed.is-touch { display: flex; }
@media (max-width: 767px) {
  .batch-toolbar .batch-toolbar-inline, .batch-toolbar .batch-toolbar-count { display: none; }
  .batch-toolbar-fixed { display: flex; }
}
.batch-toolbar-fixed {
  position: fixed;
  inset: auto 0 0;
  z-index: 150;
  justify-content: flex-end;
  padding: 0.8rem max(1.2rem, env(safe-area-inset-right)) max(0.8rem, env(safe-area-inset-bottom)) max(1.2rem, env(safe-area-inset-left));
  border-top: 1px solid var(--el-border-color, #d1d5db);
  background: var(--el-bg-color, #fff);
  color: var(--el-text-color-primary, #1f2937);
}
.batch-toolbar-fixed .batch-toolbar-count { margin-inline-end: auto; }
.batch-toolbar-fixed.is-dark { color-scheme: dark; }
body.batch-marquee-active { touch-action: none; user-select: none; cursor: crosshair; }
body.batch-marquee-active [data-batch-owner] { cursor: crosshair; }
body.batch-marquee-active [data-batch-owner][data-batch-selected='false'] {
  outline: 1px dashed var(--el-color-primary, #2563eb);
  outline-offset: -2px;
}
.batch-marquee-rect {
  position: fixed;
  z-index: 149;
  pointer-events: none;
  box-sizing: border-box;
  border: 1px solid var(--el-color-primary, #2563eb);
  background: color-mix(in srgb, var(--el-color-primary, #2563eb) 18%, transparent);
}
</style>
