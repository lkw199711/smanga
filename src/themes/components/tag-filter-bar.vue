<template>
  <div class="tm-tag-filter-bar">
    <div class="tm-tag-filter-bar__chips">
      <TagChip
        v-for="tag in tags"
        :key="tag.tagId"
        :name="tag.tagName"
        :color="tag.tagColor"
        :count="tag.mangaCount"
        :active="isSelected(tag.tagId)"
        :clickable="true"
        @click="toggle(tag.tagId)"
      />
    </div>
    <div class="tm-tag-filter-bar__actions" v-if="selectedIds.length > 0">
      <button class="tm-tag-filter-bar__clear" @click="clearAll">清除筛选</button>
      <span class="tm-tag-filter-bar__hint">已选 {{ selectedIds.length }} 个标签<span v-if="selectedIds.length > 1">（同时匹配）</span></span>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import TagChip from './tag-chip.vue'

export interface TagItem {
  tagId: number
  tagName: string
  tagColor: string
  mangaCount?: number
}

const props = defineProps<{
  tags: TagItem[]
  modelValue?: number[]
}>()

const emit = defineEmits<{
  'update:modelValue': [ids: number[]]
  change: [ids: number[]]
}>()

const selectedIds = computed(() => props.modelValue ?? [])

function isSelected(id: number): boolean {
  return selectedIds.value.includes(id)
}

function toggle(id: number) {
  const ids = isSelected(id)
    ? selectedIds.value.filter(selected => selected !== id)
    : [...selectedIds.value, id]
  emit('update:modelValue', ids)
  emit('change', ids)
}

function clearAll() {
  emit('update:modelValue', [])
  emit('change', [])
}
</script>

<style scoped>
.tm-tag-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
}

.tm-tag-filter-bar__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.8rem;
}

.tm-tag-filter-bar__actions {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-shrink: 0;
}

.tm-tag-filter-bar__clear {
  padding: 0.4rem 1rem;
  font-size: 1.2rem;
  color: var(--sd-text-secondary, #9ca3af);
  background: none;
  border: 1px solid var(--sd-border, #eaeaea);
  border-radius: 0.6rem;
  cursor: pointer;
  transition: all 0.15s;
}

.tm-tag-filter-bar__clear:hover {
  color: var(--sd-danger, #ef4444);
  border-color: var(--sd-danger, #ef4444);
}

.tm-tag-filter-bar__hint {
  font-size: 1.2rem;
  color: var(--sd-text-secondary, #9ca3af);
}
</style>
