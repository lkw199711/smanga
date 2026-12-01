<template>
  <a
    class="online-docs-link"
    href="https://lkw199711.github.io/smanga/"
    target="_blank"
    rel="noopener noreferrer"
    :aria-label="iconOnly ? $t('sidebar.onlineDocs') : undefined"
    :title="iconOnly ? $t('sidebar.onlineDocs') : undefined"
  >
    <span :class="iconClass" aria-hidden="true">🌐</span>
    <span v-if="!iconOnly">{{ $t('sidebar.onlineDocs') }}</span>
  </a>
</template>

<script setup lang="ts">
defineProps<{
  iconClass?: string
  iconOnly?: boolean
}>()
</script>

<style scoped>
.online-docs-link {
  text-decoration: none;
}
</style>
