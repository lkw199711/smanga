<script setup lang="ts">
defineProps<{
  src: string
  alt: string
  width: number
  height: number
  caption: string
}>()
</script>

<template>
  <figure class="guide-figure">
    <a :href="src" target="_blank" rel="noopener" :aria-label="'查看原图：' + alt">
      <img :src="src" :alt="alt" :width="width" :height="height" loading="lazy" decoding="async">
    </a>
    <figcaption>{{ caption }}</figcaption>
  </figure>
</template>
