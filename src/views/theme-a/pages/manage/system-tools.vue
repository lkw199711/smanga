<template>
  <section class="system-tools" aria-labelledby="system-tools-title">
    <h1 id="system-tools-title">系统工具</h1>
    <ul class="system-tools-grid">
      <li v-for="tool in tools" :key="tool.key">
        <button type="button" class="system-tool-card" aria-haspopup="dialog" @click="activeTool = tool.key">
          <span class="system-tool-icon" aria-hidden="true"><component :is="tool.icon" /></span>
          <ArrowRight class="system-tool-arrow" aria-hidden="true" />
          <span class="system-tool-copy">
            <strong>{{ tool.title }}</strong>
            <span>{{ tool.description }}</span>
          </span>
        </button>
      </li>
    </ul>

    <el-dialog
      v-for="tool in tools"
      :key="tool.key"
      :model-value="activeTool === tool.key"
      :title="tool.title"
      class="system-tool-dialog"
      width="min(900px, calc(100vw - 24px))"
      align-center
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="open => { if (!open && activeTool === tool.key) activeTool = null }"
    >
      <component :is="tool.content" />
      <template #footer>
        <RouterLink class="system-tool-queue" :to="{ name: 't-manage-jobs' }">查看任务队列</RouterLink>
      </template>
    </el-dialog>
  </section>
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowRight, Collection, FolderOpened } from '@element-plus/icons-vue'
import DirectoryMigrationTool from '@/components/directory-migration-tool.vue'
import ToptoonImportTool from '@/components/toptoon-import-tool.vue'

const tools = [
  {
    key: 'migration', title: '漫画迁移', icon: FolderOpened, content: DirectoryMigrationTool,
    description: '将漫画文件增量复制到指定目录，可用于同步到已挂载的网盘。',
  },
  {
    key: 'toptoon', title: '顶通刮削与整理', icon: Collection, content: ToptoonImportTool,
    description: '匹配顶通章节和封面，将本地漫画整理成章包并扫描入库。',
  },
] as const

const activeTool = ref<(typeof tools)[number]['key'] | null>(null)
</script>

<style scoped>
.system-tools { display: grid; gap: 1.6rem; color: var(--el-text-color-primary, #1f2937); }
.system-tools h1 { margin: 0; font-size: 2rem; }
.system-tools-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 1.2rem;
  list-style: none;
  padding: 0;
  margin: 0;
}
.system-tools-grid > li { flex: 0 1 24rem; min-width: 0; max-width: 100%; }
.system-tool-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-content: space-between;
  gap: 1.25rem .8rem;
  box-sizing: border-box;
  width: 100%;
  min-height: 15rem;
  height: 100%;
  padding: 1.5rem;
  background: var(--el-bg-color, #fff);
  color: inherit;
  border: 1px solid var(--el-border-color, #e5e7eb);
  border-radius: 1rem;
  text-align: start;
  font: inherit;
  cursor: pointer;
}
.system-tool-card:hover, .system-tool-card:focus-visible {
  border-color: var(--el-color-primary, #2563eb);
}
.system-tool-card:focus-visible { outline: 2px solid var(--el-color-primary, #2563eb); outline-offset: 2px; }
.system-tool-icon {
  display: grid;
  place-items: center;
  width: 3.6rem;
  height: 3.6rem;
  border-radius: .75rem;
  color: var(--el-color-primary, #2563eb);
  background: var(--el-color-primary-light-9, #eff6ff);
}
.system-tool-icon svg, .system-tool-arrow { width: 1.8rem; height: 1.8rem; }
.system-tool-copy { grid-column: 1 / -1; display: grid; gap: .4rem; line-height: 1.55; }
.system-tool-copy strong { font-size: 1.55rem; }
.system-tool-copy > span { font-size: 1.25rem; color: var(--el-text-color-secondary, #6b7280); }
.system-tool-arrow { align-self: center; color: var(--el-text-color-secondary, #6b7280); }
.system-tool-queue { color: var(--el-color-primary, #2563eb); }

:global(.system-tool-dialog.el-dialog) {
  display: flex;
  flex-direction: column;
  max-height: calc(100dvh - 24px);
}
:global(.system-tool-dialog .el-dialog__body) {
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}
:global(.system-tool-dialog .el-dialog__header),
:global(.system-tool-dialog .el-dialog__footer) { flex: 0 0 auto; }
</style>
