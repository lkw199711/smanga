<template>
  <div class="manga-list-controls" :class="{ 'manga-list-controls--mobile': mobile }">
    <Teleport :to="mobileHeaderActions" :disabled="!mobileHeaderActions">
      <div class="manga-list-header" :class="{ 'manga-list-header--mobile': mobile, 'manga-list-header--batch': batch.active.value, 'manga-list-header--filter': filterOpen }">
        <div class="manga-list-header-main" :inert="filterOpen">
          <div class="manga-list-header-track">
            <div class="manga-list-header-title" :inert="batch.active.value">
              <button
                v-if="mobileMenuOpen !== null"
                type="button"
                :class="`s${variant}-menu-toggle`"
                aria-label="菜单"
                :aria-expanded="mobileMenuOpen"
                :disabled="batch.active.value || filterOpen"
                @click="toggleMenu"
              >☰</button>
              <h1 :title="title">{{ title }}</h1>
              <span v-if="total > 0" class="manga-list-count" :title="`共 ${total} 部漫画`">{{ total }}</span>
              <MangaListLayoutToggle
                v-if="mobile"
                class="manga-list-action"
                icon-only
                :disabled="batch.active.value || filterOpen"
              />
              <button
                ref="filterButton"
                type="button"
                class="manga-list-filter-button"
                :class="filterToggleClass"
                aria-label="筛选"
                :aria-expanded="filterOpen"
                :aria-controls="filterId"
                title="打开筛选"
                :disabled="batch.active.value || filterOpen"
                @click="openFilter"
              >
                <svg v-if="variant === 'd'" aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                </svg>
                <span v-else :class="`${filterToggleClass}-icon`" aria-hidden="true">🔎</span>
                <span class="manga-list-filter-label">筛选</span>
                <span v-if="hasFilter" :class="`t${variant}-filter-dot`" aria-hidden="true"></span>
              </button>
            </div>
            <div ref="selectionTarget" class="manga-list-header-selection" role="group" aria-label="多选控制" :inert="!batch.active.value" />
          </div>
          <BatchToolbar
            kind="manga"
            :batch="batch"
            :rows="rows"
            :scope="scope"
            :disabled="loading || filterOpen"
            :refresh="refresh"
            :selection-target="selectionTarget"
            :panel-target="batchTarget"
            :trigger-class="filterToggleClass"
            @toggle="onBatchToggle"
          />
        </div>
        <div
          ref="filterHeader"
          class="manga-list-header-search"
          role="group"
          aria-label="筛选漫画"
          tabindex="-1"
          :inert="!filterOpen"
          @keydown.esc.stop="closeFilter"
        >
          <div class="manga-list-search-field">
            <slot name="search" :submit-search="submitSearch" :clear-keyword="clearKeyword" />
          </div>
          <button type="button" class="manga-list-filter-button" :class="filterToggleClass" :disabled="!filterOpen" @click="closeFilter">
            <svg v-if="variant === 'd'" aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
            <span v-else :class="`${filterToggleClass}-icon`" aria-hidden="true">🔎</span>
            <span>退出</span>
          </button>
        </div>
      </div>
    </Teleport>

    <slot />

    <div
      v-show="panelOpen"
      ref="panel"
      class="manga-list-panel"
      :class="{ 'manga-list-panel--open': panelOpen, 'manga-list-panel--filter': filterOpen }"
      :style="{ bottom: filterOpen && keyboardInset ? `${keyboardInset}px` : undefined }"
    >
      <section v-show="filterOpen" :id="filterId" class="manga-list-filter" aria-label="排序方式" @keydown.esc.stop="closeFilter">
        <slot name="sort" />
      </section>
      <div ref="batchTarget" />
    </div>
    <div v-if="panelHeight" :style="{ height: `${panelHeight}px` }" aria-hidden="true" />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { mobileHeaderActionsKey, mobileHeaderMenuKey } from '@/themes/composables/use-mobile-header-actions'
import type { BatchRow, BatchSelection } from '@/themes/composables/use-batch-selection'
import BatchToolbar from './batch-toolbar.vue'
import MangaListLayoutToggle from './manga-list-layout-toggle.vue'

const props = defineProps<{
  variant: 'a' | 'b' | 'd'
  title: string
  total: number
  appliedKeyword: string
  order: string
  batch: BatchSelection
  rows: BatchRow[]
  scope: string
  loading: boolean
  refresh: () => unknown | Promise<unknown>
}>()
const keyword = defineModel<string>('keyword', { required: true })
const emit = defineEmits<{ search: [] }>()
const mobileHeaderActions = inject(mobileHeaderActionsKey, null)
const mobileMenuOpen = inject(mobileHeaderMenuKey, null)
const mobile = mobileHeaderActions !== null
const filterId = useId()
const filterOpen = ref(false)
const panelOpen = computed(() => filterOpen.value || props.batch.active.value)
const filterButton = ref<HTMLButtonElement | null>(null)
const filterHeader = ref<HTMLElement | null>(null)
const filterToggleClass = computed(() => `t${props.variant}-filter-toggle`)
const hasFilter = computed(() => Boolean(props.appliedKeyword) || props.order !== 'updateTimeDesc')
const selectionTarget = ref<HTMLElement | null>(null)
const batchTarget = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const panelHeight = ref(0)
const keyboardInset = ref(0)
const viewport = window.visualViewport
let panelObserver: ResizeObserver | undefined

function updateKeyboardInset() {
  if (!mobile || !viewport) return
  keyboardInset.value = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
}

onMounted(() => {
  if (panel.value && typeof ResizeObserver !== 'undefined') {
    panelObserver = new ResizeObserver(() => { panelHeight.value = panel.value?.offsetHeight ?? 0 })
    panelObserver.observe(panel.value)
  }
  viewport?.addEventListener('resize', updateKeyboardInset)
  viewport?.addEventListener('scroll', updateKeyboardInset)
})

onBeforeUnmount(() => {
  panelObserver?.disconnect()
  viewport?.removeEventListener('resize', updateKeyboardInset)
  viewport?.removeEventListener('scroll', updateKeyboardInset)
})

async function closeFilter() {
  filterOpen.value = false
  await nextTick()
  filterButton.value?.focus({ preventScroll: true })
}

async function openFilter() {
  if (props.batch.active.value || filterOpen.value) return
  if (mobileMenuOpen) mobileMenuOpen.value = false
  filterOpen.value = true
  await nextTick()
  filterHeader.value?.focus({ preventScroll: true })
}

function toggleMenu() {
  if (mobileMenuOpen && !filterOpen.value && !props.batch.active.value) mobileMenuOpen.value = !mobileMenuOpen.value
}

function onBatchToggle() {
  filterOpen.value = false
  if (props.batch.active.value && mobileMenuOpen) mobileMenuOpen.value = false
}

function submitSearch() {
  emit('search')
  void closeFilter()
}

function clearKeyword() {
  keyword.value = ''
  emit('search')
}
</script>

<style>
.manga-list-controls, .manga-list-header {
  --manga-control-bg: var(--bg2, #fff);
  --manga-control-text: var(--fg, #1f2937);
  --manga-control-border: var(--border, #e2e8f0);
  --manga-control-accent: var(--accent, #2563eb);
}

.sa-dark :is(.manga-list-controls, .manga-list-header) {
  --manga-control-bg: var(--sa-card, #1e293b);
  --manga-control-text: var(--sa-text, #f1f5f9);
  --manga-control-border: var(--sa-border, #334155);
  --manga-control-accent: #93c5fd;
}

.tb-dark :is(.manga-list-controls, .manga-list-header) {
  --manga-control-bg: var(--sb-card, #242432);
  --manga-control-text: var(--sb-text, #f1f5f9);
  --manga-control-border: var(--sb-border, #383849);
  --manga-control-accent: #a5b4fc;
}

.manga-list-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  overflow: hidden;
  padding-bottom: 1.2rem;
  margin-bottom: 1.6rem;
  border-bottom: 1px solid var(--manga-control-border);
  color: var(--manga-control-text);
}

.manga-list-header--mobile {
  padding: 0;
  margin: 0;
  border: 0;
}

.manga-list-header-main,
.manga-list-header-search {
  display: flex;
  grid-area: 1 / 1;
  align-items: center;
  gap: 0.8rem;
  min-width: 0;
  transition: transform 240ms ease, opacity 180ms ease;
}

.manga-list-header-search { transform: translateX(100%); opacity: 0; }
.manga-list-header--filter .manga-list-header-main { transform: translateX(-100%); opacity: 0; }
.manga-list-header--filter .manga-list-header-search { transform: translateX(0); opacity: 1; }
.manga-list-header-search > button { flex-shrink: 0; white-space: nowrap; }
.manga-list-search-field { flex: 1; min-width: 0; }
.manga-list-header--mobile .manga-list-header-main,
.manga-list-header--mobile .manga-list-header-search { gap: 0.5rem; }
.manga-list-header--mobile .manga-list-search-field input { font-size: max(16px, 1.5rem); }
.manga-list-header--mobile .manga-list-search-field :is(.ta-search-submit, .tb-search-submit) { padding: 0.5rem 1rem; }

.manga-list-header-track {
  display: grid;
  flex: 1;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
  overflow: hidden;
}

.manga-list-header-title,
.manga-list-header-selection {
  display: flex;
  grid-area: 1 / 1;
  align-items: center;
  min-width: 0;
  transition: transform 240ms ease, opacity 180ms ease;
}

.manga-list-header-title { gap: 0.8rem; }
.manga-list-header--mobile .manga-list-header-title { gap: 0.5rem; }
.manga-list-header-title > button { flex-shrink: 0; }
.manga-list-header-selection { transform: translateX(100%); opacity: 0; overflow-x: auto; scrollbar-width: none; }
.manga-list-header--batch .manga-list-header-title { transform: translateX(-100%); opacity: 0; }
.manga-list-header--batch .manga-list-header-selection { transform: translateX(0); opacity: 1; }

.manga-list-header-selection .batch-toolbar-selection {
  flex: none;
  flex-wrap: nowrap;
  gap: 0.4rem;
}

@media (prefers-reduced-motion: reduce) {
  .manga-list-header-title, .manga-list-header-selection,
  .manga-list-header-main, .manga-list-header-search { transition: none; }
}

.manga-list-header h1 {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 2rem;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.manga-list-header--mobile h1 { font-size: 1.7rem; }

.manga-list-count {
  flex: none;
  padding: 0.3rem 0.7rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--manga-control-accent) 10%, var(--manga-control-bg));
  color: var(--manga-control-accent);
  font-size: 1.2rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.manga-list-action {
  appearance: none;
  display: inline-flex;
  position: relative;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 3.2rem;
  padding: 0.35rem 1rem;
  border: 1px solid var(--manga-control-border);
  border-radius: 999px;
  color: var(--manga-control-text);
  background: color-mix(in srgb, var(--manga-control-text) 4%, var(--manga-control-bg));
  font-family: inherit;
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.25;
  white-space: nowrap;
  cursor: pointer;
}

.manga-list-header--mobile .manga-list-header-main button,
.manga-list-header--mobile .manga-list-header-search > button { min-height: 3.6rem; }
.manga-list-header .batch-toolbar-trigger .el-icon { font-size: 1.4rem; }
.manga-list-header--mobile .batch-toolbar-count-unit { display: none; }
.manga-list-header--mobile .batch-toolbar-count { font-size: 1.2rem; }
.manga-list-header--mobile .manga-list-header-selection .manga-list-action { padding-inline: 0.55rem; font-size: 1.2rem; }
@media (max-width: 374px) {
  .manga-list-header--mobile.manga-list-header--batch .manga-list-header-main { gap: 0.35rem; }
  .manga-list-header--mobile .manga-list-header-selection .batch-toolbar-selection { gap: 0.3rem; }
  .manga-list-header--mobile .manga-list-header-selection .manga-list-action { padding-inline: 0.4rem; }
  .manga-list-header--mobile .batch-toolbar-exit-label { display: none; }
  .manga-list-header--mobile.manga-list-header--batch .batch-toolbar-trigger button {
    width: 3.2rem;
    justify-content: center;
    padding-inline: 0;
  }
  .manga-list-header--mobile .manga-list-filter-button { padding-inline: 0.6rem; }
  .manga-list-header--mobile .manga-list-search-field :is(.ta-search, .tb-search) { gap: 0.3rem; padding-inline-start: 0.7rem; }
  .manga-list-header--mobile .manga-list-search-field :is(.ta-search-submit, .tb-search-submit) { padding-inline: 0.6rem; }
}
.manga-list-action:disabled { opacity: 0.48; cursor: default; }
.manga-list-action:focus-visible { outline: 2px solid var(--manga-control-accent); outline-offset: 2px; }
.manga-list-action:hover:not(:disabled),
.manga-list-action[aria-pressed='true'] {
  border-color: color-mix(in srgb, var(--manga-control-accent) 40%, var(--manga-control-border));
  background: color-mix(in srgb, var(--manga-control-accent) 12%, var(--manga-control-bg));
  color: var(--manga-control-accent);
}
.manga-list-action--danger { color: var(--el-color-danger, #dc2626); }

.manga-list-panel {
  position: fixed;
  z-index: 150;
  inset: auto 1.2rem 1.2rem;
  box-sizing: border-box;
  width: min(100% - 2.4rem, 64rem);
  max-height: 50vh;
  margin-inline: auto;
  padding: 0.35rem 0.6rem;
  overflow-y: auto;
  border: 1px solid var(--manga-control-border);
  border-radius: 1.4rem;
  background: var(--manga-control-bg);
  color: var(--manga-control-text);
  box-shadow: 0 -0.3rem 2rem rgb(0 0 0 / 12%);
}

.manga-list-controls--mobile .manga-list-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: center;
  z-index: 105;
  inset: auto 0 0;
  width: 100%;
  min-height: 7rem;
  padding-inline: max(0.6rem, env(safe-area-inset-left)) max(0.6rem, env(safe-area-inset-right));
  padding-bottom: max(0.35rem, env(safe-area-inset-bottom));
  border-inline-width: 0;
  border-bottom: 0;
  border-radius: 1.4rem 1.4rem 0 0;
}

.manga-list-pagination {
  display: flow-root;
  min-height: calc(8rem + max(32px, 3.6rem));
}
.manga-list-controls--mobile .manga-list-pagination { min-height: 4.8rem; }
.manga-list-controls.manga-list-controls--mobile .media-pager { margin-top: 1.2rem; }
.manga-list-controls--mobile .batch-toolbar-panel { gap: 0.5rem; }
.manga-list-controls--mobile .batch-toolbar-panel .manga-list-action { padding-inline: 0.5rem; }
.manga-list-controls .manga-list-panel--filter {
  border-radius: 0;
  box-shadow: none;
}

@supports selector(:has(*)) {
  .manga-list-controls--mobile .manga-list-panel { min-height: 0; }

  :is(.style-a-mobile, .style-b-mobile, .style-d-mobile):has(.manga-list-pagination)
    > :is(.sa-mobile-main, .sb-mobile-main, .sd-mobile-main) {
    padding-bottom: 0;
  }

  :is(.style-a-mobile, .style-b-mobile, .style-d-mobile):has(.manga-list-pagination)
    > :is(.sa-mobile-nav-bar, .sb-mobile-nav-bar, .sd-mobile-nav-bar) {
    position: relative;
    flex: none;
    padding-bottom: max(0.8rem, env(safe-area-inset-bottom, 0px));
  }

  /* Keep the navigation height available to automatic pagination while the panel is open. */
  :is(.style-a-mobile, .style-b-mobile, .style-d-mobile):has(.manga-list-panel--open)
    > :is(.sa-mobile-nav-bar, .sb-mobile-nav-bar, .sd-mobile-nav-bar) {
    opacity: 0;
    pointer-events: none;
  }
}
</style>
