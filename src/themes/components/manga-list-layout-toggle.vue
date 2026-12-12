<template>
  <button
    type="button"
    class="manga-list-layout-toggle"
    :class="{ 'manga-list-layout-toggle--icon-only': iconOnly }"
    :aria-label="$t('mangaListLayout.switchTo', { layout: $t(label) })"
    :title="$t('mangaListLayout.switchTo', { layout: $t(label) })"
    @click="toggleLayout"
  >
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round">
      <path v-if="nextLayout === 'infinite'" d="M3 4h11v4H3z M3 11h11v4H3z M3 18h11v3H3z M19 4v16m-3-3 3 3 3-3" />
      <path v-else d="M3 4h18v12H3z M8 20H5m8 0h-3m9 0h-3" />
    </svg>
    <span v-if="!iconOnly">{{ $t(label) }}</span>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { preferencesStore } from '@/store/preferences'

defineProps<{ iconOnly?: boolean }>()
const nextLayout = computed(() => preferencesStore.mangaListLayout === 'infinite' ? 'paged' : 'infinite')
const label = computed(() => `mangaListLayout.${nextLayout.value}`)

function toggleLayout() {
  preferencesStore.setMangaListLayout(nextLayout.value)
}
</script>

<style scoped>
.manga-list-layout-toggle {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  white-space: nowrap;
}

.manga-list-layout-toggle svg {
  flex: none;
}

.manga-list-layout-toggle--icon-only {
  width: 3.6rem;
  padding-inline: 0;
}
</style>
