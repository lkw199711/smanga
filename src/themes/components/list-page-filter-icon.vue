<template>
  <svg v-if="variant === 'd'" aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
  </svg>
  <span v-else :class="`t${variant}-filter-toggle-icon`" aria-hidden="true">🔎</span>
</template>

<script setup lang="ts">
defineProps<{ variant: 'a' | 'b' | 'd' }>()
</script>
