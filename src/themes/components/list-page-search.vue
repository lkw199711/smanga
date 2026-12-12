<template>
  <form class="list-page-search" @submit.prevent="emit('search')">
    <input v-model="keyword" :aria-label="label" :placeholder="placeholder" enterkeyhint="search" maxlength="200" />
    <button v-if="keyword" type="button" class="list-page-search-clear" aria-label="清空搜索" @click="clear">×</button>
    <button type="submit" class="list-page-action">搜索</button>
  </form>
</template>

<script setup lang="ts">
defineProps<{ label: string; placeholder: string }>()

const keyword = defineModel<string>({ required: true })
const emit = defineEmits<{ search: []; clear: [] }>()

function clear() {
  keyword.value = ''
  emit('clear')
}
</script>

<style scoped>
.list-page-search {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-width: 0;
  padding: 0.25rem 0.3rem 0.25rem 1rem;
  border: 1px solid var(--list-control-border);
  border-radius: 999px;
  background: var(--list-control-bg);
}
.list-page-search:focus-within { border-color: var(--list-control-accent); }
.list-page-search input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--list-control-text);
  font: inherit;
}
.list-page-search-clear {
  flex: none;
  align-self: stretch;
  width: 2.4rem;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--list-control-text);
  font: inherit;
  cursor: pointer;
}
</style>
