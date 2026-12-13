<template>
  <div class="list-page-controls" :class="{ 'list-page-controls--mobile': mobile }">
    <Teleport :to="mobileHeaderActions" :disabled="!mobileHeaderActions">
      <div class="list-page-header" :class="{
        'list-page-header--mobile': mobile,
        'list-page-header--batch': batch.active.value,
        'list-page-header--filter': filterOpen,
      }">
        <div class="list-page-header-main" :inert="filterOpen">
          <div class="list-page-header-track">
            <div class="list-page-header-title" :class="{ 'list-page-header-title--search': mobileInlineSearch }" :inert="batch.active.value">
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
              <span v-if="total > 0 && !countBesideTabs" class="list-page-count" :title="countLabel">{{ total }}</span>
              <div v-if="mobileInlineSearch" class="list-page-search-field">
                <slot name="inlineSearch" :disabled="batch.active.value || filterOpen" />
              </div>
              <slot name="actions" :mobile="mobile" :disabled="batch.active.value || filterOpen" />
              <button
                v-if="hasFilterControls"
                ref="filterButton"
                type="button"
                class="list-page-filter-button"
                :class="filterToggleClass"
                :aria-label="filterButtonLabel"
                :aria-expanded="filterOpen"
                :aria-controls="filterId"
                :title="`打开${filterButtonLabel}`"
                :disabled="batch.active.value || filterOpen"
                @click="openFilter"
              >
                <ListPageFilterIcon :variant="variant" />
                <span class="list-page-filter-label">{{ filterButtonLabel }}</span>
                <span v-if="hasFilter" :class="`t${variant}-filter-dot`" aria-hidden="true"></span>
              </button>
            </div>
            <div ref="selectionTarget" class="list-page-header-selection" role="group" aria-label="多选控制" :inert="!batch.active.value" />
          </div>
          <div v-if="!mobile && slots.inlineSearch" class="list-page-search-field list-page-inline-search">
            <slot name="inlineSearch" :disabled="batch.active.value || filterOpen" />
          </div>
          <BatchToolbar
            :kind="kind"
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
          v-if="hasFilterControls"
          ref="filterHeader"
          :id="slots.filter ? undefined : filterId"
          class="list-page-header-search"
          role="group"
          :aria-label="filterLabel"
          tabindex="-1"
          :inert="!filterOpen"
          @keydown.esc.stop="closeFilter"
        >
          <div class="list-page-search-field">
            <slot name="search" :submit-search="submitSearch">
              <span class="list-page-filter-heading">{{ filterLabel }}</span>
            </slot>
          </div>
          <button type="button" class="list-page-filter-button" :class="filterToggleClass" :disabled="!filterOpen" @click="closeFilter">
            <ListPageFilterIcon :variant="variant" />
            <span>退出</span>
          </button>
        </div>
        <div v-if="mobile && slots.persistent" class="list-page-header-persistent" :class="{ 'list-page-header-persistent--count': countBesideTabs && total > 0 }">
          <slot name="persistent" :mobile="true" />
          <span v-if="countBesideTabs && total > 0" class="list-page-count" :title="countLabel">{{ total }}</span>
        </div>
      </div>
    </Teleport>

    <div v-if="!mobile && slots.persistent" class="list-page-secondary">
      <slot name="persistent" :mobile="false" />
    </div>

    <slot />

    <div
      v-show="panelOpen"
      ref="panel"
      class="list-page-panel"
      :class="{ 'list-page-panel--open': panelOpen, 'list-page-panel--filter': filterOpen }"
      :style="{ bottom: filterOpen && keyboardInset ? `${keyboardInset}px` : undefined }"
    >
      <section v-if="slots.filter" v-show="filterOpen" :id="filterId" class="list-page-filter" :aria-label="filterPanelLabel" @keydown.esc.stop="closeFilter">
        <slot name="filter" :close-filter="closeFilter" />
      </section>
      <div ref="batchTarget" />
    </div>
    <div v-if="panelHeight" :style="{ height: `${panelHeight}px` }" aria-hidden="true" />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, useId, useSlots } from 'vue'
import { mobileHeaderActionsKey, mobileHeaderMenuKey } from '@/themes/composables/use-mobile-header-actions'
import type { BatchKind, BatchRow, BatchSelection } from '@/themes/composables/use-batch-selection'
import BatchToolbar from './batch-toolbar.vue'
import ListPageFilterIcon from './list-page-filter-icon.vue'

const props = withDefaults(defineProps<{
  variant: 'a' | 'b' | 'd'
  title: string
  total: number
  kind: BatchKind
  countLabel: string
  filterLabel?: string
  filterButtonLabel?: string
  filterPanelLabel?: string
  hasFilter?: boolean
  batch: BatchSelection
  rows: BatchRow[]
  scope: string
  loading: boolean
  refresh: () => unknown | Promise<unknown>
}>(), { filterButtonLabel: '筛选', filterLabel: '筛选' })
const slots = useSlots()
const hasFilterControls = Boolean(slots.search || slots.filter)
const emit = defineEmits<{ search: [] }>()
const mobileHeaderActions = inject(mobileHeaderActionsKey, null)
const mobileMenuOpen = inject(mobileHeaderMenuKey, null)
const mobile = mobileHeaderActions !== null
const mobileInlineSearch = mobile && Boolean(slots.inlineSearch)
const countBesideTabs = mobileInlineSearch && Boolean(slots.persistent)
const filterId = useId()
const filterOpen = ref(false)
const panelOpen = computed(() => (filterOpen.value && Boolean(slots.filter)) || props.batch.active.value)
const filterButton = ref<HTMLButtonElement | null>(null)
const filterHeader = ref<HTMLElement | null>(null)
const filterToggleClass = computed(() => `t${props.variant}-filter-toggle`)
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
</script>

<style>
.list-page-controls, .list-page-header {
  --list-control-bg: var(--bg2, #fff);
  --list-control-text: var(--fg, #1f2937);
  --list-control-border: var(--border, #e2e8f0);
  --list-control-accent: var(--accent, #2563eb);
}

.sa-dark :is(.list-page-controls, .list-page-header) {
  --list-control-bg: var(--sa-card, #1e293b);
  --list-control-text: var(--sa-text, #f1f5f9);
  --list-control-border: var(--sa-border, #334155);
  --list-control-accent: #93c5fd;
}

.tb-dark :is(.list-page-controls, .list-page-header) {
  --list-control-bg: var(--sb-card, #242432);
  --list-control-text: var(--sb-text, #f1f5f9);
  --list-control-border: var(--sb-border, #383849);
  --list-control-accent: #a5b4fc;
}

.list-page-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  overflow: hidden;
  padding-bottom: 1.2rem;
  margin-bottom: 1.6rem;
  border-bottom: 1px solid var(--list-control-border);
  color: var(--list-control-text);
}

.list-page-header--mobile {
  padding: 0;
  margin: 0;
  border: 0;
}

.list-page-header-persistent { min-width: 0; }
.list-page-header-persistent--count {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.6rem;
}
.list-page-secondary { margin-bottom: 1.8rem; }

.list-page-header-main,
.list-page-header-search {
  display: flex;
  grid-area: 1 / 1;
  align-items: center;
  gap: 0.8rem;
  min-width: 0;
  transition: transform 240ms ease, opacity 180ms ease;
}

.list-page-header-search { transform: translateX(100%); opacity: 0; }
.list-page-header--filter .list-page-header-main { transform: translateX(-100%); opacity: 0; }
.list-page-header--filter .list-page-header-search { transform: translateX(0); opacity: 1; }
.list-page-header-search > button { flex-shrink: 0; white-space: nowrap; }
.list-page-search-field { flex: 1; min-width: 0; }
.list-page-inline-search { flex: 0 1 clamp(20rem, 52%, 56rem); }
.list-page-header--batch .list-page-inline-search { flex-basis: clamp(18rem, 38%, 34rem); }
.list-page-filter-heading { font-weight: 600; }
.list-page-header--mobile .list-page-header-main,
.list-page-header--mobile .list-page-header-search { gap: 0.5rem; }
.list-page-header--mobile .list-page-search-field input { font-size: max(16px, 1.5rem); }


.list-page-header-track {
  display: grid;
  flex: 1;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
  overflow: hidden;
}

.list-page-header-title,
.list-page-header-selection {
  display: flex;
  grid-area: 1 / 1;
  align-items: center;
  min-width: 0;
  transition: transform 240ms ease, opacity 180ms ease;
}

.list-page-header-title { gap: 0.8rem; }
.list-page-header--mobile .list-page-header-title { gap: 0.5rem; }
.list-page-header-title--search { transition: none; }
.list-page-header-title > button { flex-shrink: 0; }
.list-page-header-selection { transform: translateX(100%); opacity: 0; overflow-x: auto; scrollbar-width: none; }
.list-page-header--batch .list-page-header-title { transform: translateX(-100%); opacity: 0; }
.list-page-header--batch .list-page-header-selection { transform: translateX(0); opacity: 1; }

.list-page-header-selection .batch-toolbar-selection {
  flex: none;
  flex-wrap: nowrap;
  gap: 0.4rem;
}

@media (prefers-reduced-motion: reduce) {
  .list-page-header-title, .list-page-header-selection,
  .list-page-header-main, .list-page-header-search { transition: none; }
}

.list-page-header h1 {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 2rem;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.list-page-header--mobile h1 {
  font-size: 1.7rem;
  line-height: 1.5;
}

.list-page-header-title--search h1 {
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
}

.list-page-count {
  flex: none;
  padding: 0.3rem 0.7rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--list-control-accent) 10%, var(--list-control-bg));
  color: var(--list-control-accent);
  font-size: 1.2rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.list-page-action {
  appearance: none;
  display: inline-flex;
  position: relative;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 3.2rem;
  padding: 0.35rem 1rem;
  border: 1px solid var(--list-control-border);
  border-radius: 999px;
  color: var(--list-control-text);
  background: color-mix(in srgb, var(--list-control-text) 4%, var(--list-control-bg));
  font-family: inherit;
  font-size: 1.25rem;
  font-weight: 600;
  line-height: 1.25;
  white-space: nowrap;
  cursor: pointer;
}

.list-page-header--mobile .list-page-header-main button,
.list-page-header--mobile .list-page-header-search > button { min-height: 3.6rem; }
.list-page-header .batch-toolbar-trigger .el-icon { font-size: 1.4rem; }
.list-page-header--mobile .batch-toolbar-count-unit { display: none; }
.list-page-header--mobile .batch-toolbar-count { font-size: 1.2rem; }
.list-page-header--mobile .list-page-header-selection .list-page-action { padding-inline: 0.55rem; font-size: 1.2rem; }
@media (max-width: 374px) {
  .list-page-header--mobile.list-page-header--batch .list-page-header-main { gap: 0.35rem; }
  .list-page-header--mobile .list-page-header-selection .batch-toolbar-selection { gap: 0.3rem; }
  .list-page-header--mobile .list-page-header-selection .list-page-action { padding-inline: 0.4rem; }
  .list-page-header--mobile .batch-toolbar-exit-label { display: none; }
  .list-page-header--mobile.list-page-header--batch .batch-toolbar-trigger button {
    width: 3.2rem;
    justify-content: center;
    padding-inline: 0;
  }
  .list-page-header--mobile .list-page-filter-button { padding-inline: 0.6rem; }


}
.list-page-action:disabled { opacity: 0.48; cursor: default; }
.list-page-action:focus-visible { outline: 2px solid var(--list-control-accent); outline-offset: 2px; }
.list-page-action:hover:not(:disabled),
.list-page-action[aria-pressed='true'] {
  border-color: color-mix(in srgb, var(--list-control-accent) 40%, var(--list-control-border));
  background: color-mix(in srgb, var(--list-control-accent) 12%, var(--list-control-bg));
  color: var(--list-control-accent);
}
.list-page-action--danger { color: var(--el-color-danger, #dc2626); }

.list-page-panel {
  position: fixed;
  z-index: 150;
  inset: auto 1.2rem 1.2rem;
  box-sizing: border-box;
  width: min(100% - 2.4rem, 64rem);
  max-height: 50vh;
  margin-inline: auto;
  padding: 0.35rem 0.6rem;
  overflow-y: auto;
  border: 1px solid var(--list-control-border);
  border-radius: 1.4rem;
  background: var(--list-control-bg);
  color: var(--list-control-text);
  box-shadow: 0 -0.3rem 2rem rgb(0 0 0 / 12%);
}

.list-page-controls--mobile .list-page-panel {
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

.list-page-controls--mobile .batch-toolbar-panel { gap: 0.5rem; }
.list-page-controls--mobile .batch-toolbar-panel .list-page-action { padding-inline: 0.5rem; }
.list-page-controls .list-page-panel--filter {
  border-radius: 0;
  box-shadow: none;
}

@supports selector(:has(*)) {
  .list-page-controls--mobile .list-page-panel { min-height: 0; }

  /* Keep the navigation height available to automatic pagination while the panel is open. */
  :is(.style-a-mobile, .style-b-mobile, .style-d-mobile):has(.list-page-panel--open)
    > :is(.sa-mobile-nav-bar, .sb-mobile-nav-bar, .sd-mobile-nav-bar) {
    opacity: 0;
    pointer-events: none;
  }
}
.ta-filter-toggle {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.5rem 1rem;
  font-size: 1.25rem;
  font-weight: 600;
  color: #4b5563;
  background: #f3f4f6;
  border: 1px solid transparent;
  border-radius: 999px;
  cursor: pointer;
  flex-shrink: 0;
  transition: all 0.15s;
}

.ta-filter-toggle:hover {
  background: #e5e7eb;
  color: #111827;
}

.ta-filter-toggle.is-open {
  color: #2563eb;
  background: #eff6ff;
  border-color: #bfdbfe;
}

.ta-filter-toggle-icon {
  font-size: 1.3rem;
  line-height: 1;
}

.ta-filter-dot {
  position: absolute;
  top: 0.2rem;
  right: 0.4rem;
  width: 0.7rem;
  height: 0.7rem;
  background: #ef4444;
  border-radius: 50%;
  box-shadow: 0 0 0 2px #fff;
}

.tb-filter-toggle {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.5rem 1rem;
  font-size: 1.25rem;
  font-weight: 600;
  color: #4b5563;
  background: rgba(255, 255, 255, 0.8);
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: 999px;
  cursor: pointer;
  flex-shrink: 0;
  transition: all 0.15s;
}

.tb-filter-toggle:hover {
  background: rgba(255, 255, 255, 1);
  color: #1f2937;
}

.tb-filter-toggle.is-open {
  color: #2563eb;
  background: rgba(37, 99, 235, 0.1);
  border-color: rgba(37, 99, 235, 0.3);
}

.tb-filter-toggle-icon {
  font-size: 1.3rem;
  line-height: 1;
}

.tb-filter-dot {
  position: absolute;
  top: 0.2rem;
  right: 0.4rem;
  width: 0.7rem;
  height: 0.7rem;
  background: #ef4444;
  border-radius: 50%;
  box-shadow: 0 0 0 2px #fff;
}

.td-filter-toggle { flex: none; display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.5rem 1rem; font-size: 1.3rem; border: 1px solid var(--border); background: var(--bg2); color: var(--fg); border-radius: 999px; cursor: pointer; transition: all .2s; position: relative; }
.td-filter-toggle:hover { border-color: var(--accent); color: var(--accent); }
.td-filter-toggle.is-open { border-color: var(--accent); color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, transparent); }
.td-filter-dot { position: absolute; top: 0.3rem; right: 0.4rem; width: 0.6rem; height: 0.6rem; border-radius: 50%; background: #ef4444; }

@media (max-width: 48rem) {
  .td-filter-toggle:not(.is-open) .list-page-filter-label { display: none; }
  .td-filter-toggle { padding: 0.5rem 0.8rem; }
}
</style>
