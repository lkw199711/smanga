<script setup lang="ts">
import { withBase } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import storagePreview from '../../../src/views/wiki/assets/storage-root-guide/smanga-select-preset.png'

const { Layout } = DefaultTheme
</script>

<template>
  <Layout>
    <template #home-hero-image>
      <a class="home-guide-preview" :href="withBase('/storage/network-drive.html')">
        <div class="home-guide-preview-bar">
          <span>网盘根路径</span>
          <code>/vol02:/vol02</code>
        </div>
        <img
          :src="storagePreview"
          width="810"
          height="357"
          alt="标注了 115 网盘预设位置的 Smanga 新建存储根页面"
          fetchpriority="high"
        >
      </a>
    </template>
  </Layout>
</template>
