<template>
  <div class="ta-manage">
    <div class="ta-page-head"><h1>管理面板</h1></div>
    <div class="ta-manage-nav">
      <button v-for="tab in tabs" :key="tab.key" :class="['ta-tab', { active: activeTab === tab.key }]" @click="activeTab = tab.key">{{ tab.label }}</button>
    </div>
    <div class="ta-manage-content">
      <div class="ta-manage-card">
        <div class="ta-manage-card-title">{{ activeTabInfo.label }}</div>
        <div class="ta-manage-card-desc">{{ activeTabInfo.desc }}</div>
        <button class="ta-btn-primary" @click="go(activeTabInfo.path)">打开</button>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '@/store/session'

const session = useSessionStore()
const tabs = computed(() => [
  { key: 'user', label: '用户管理', desc: '管理系统用户与权限', path: '/manage/users' },
  { key: 'media', label: '媒体库管理', desc: '新增/修改媒体库与扫描', path: '/manage/media' },
  { key: 'manga', label: '漫画管理', desc: '批量操作漫画元数据', path: '/manage/manga' },
  { key: 'chapter', label: '章节管理', desc: '管理章节与压缩缓存', path: '/manage/chapters' },
  { key: 'path', label: '路径管理', desc: '管理扫描路径与索引', path: '/manage/paths' },
  { key: 'storage-root', label: '存储根管理', desc: '管理本地磁盘、NAS 与网盘挂载位置', path: '/manage/storage-roots' },
  { key: 'bookmark', label: '书签管理', desc: '批量删除与整理书签', path: '/manage/bookmarks' },
  { key: 'tag', label: '标签管理', desc: '维护标签与关联关系', path: '/manage/tags' },
  { key: 'compress', label: '解压管理', desc: '解压/压缩相关任务', path: '/manage/compress' },
  { key: 'jobs', label: '任务管理', desc: '查看后台任务队列', path: '/manage/jobs' },
  { key: 'system-tools', label: '系统工具', desc: '目录迁移与服务器维护工具', path: '/manage/system-tools' },
  { key: 'manga-sync', label: '漫画同步', desc: '同步漫画数据与元信息', path: '/manage/sync' },
  { key: 'manga-share', label: '漫画分享', desc: '管理漫画分享与导出', path: '/manage/share' },
  { key: 'p2p', label: 'P2P管理', desc: '管理P2P共享与节点', path: '/manage/p2p' },
  { key: 'serve-setting', label: '服务器设置', desc: '配置服务器参数与性能', path: '/manage/server' },
  { key: 'log', label: '系统日志', desc: '查看服务器日志', path: '/manage/log' },
].filter(tab => tab.key !== 'log' || session.isAdmin))

const activeTab = ref('user')
const activeTabInfo = computed(() => tabs.value.find((t) => t.key === activeTab.value) || tabs.value[0])

const router = useRouter()
function go(path: string) {
  router.push(path)
}
</script>

<style scoped>
.ta-page-head { margin-bottom: 2.4rem; }
.ta-page-head h1 { font-size: 2rem; font-weight: 700; margin: 0; }
.ta-manage-nav { display: flex; flex-wrap: wrap; gap: 0.6rem; margin-bottom: 2.4rem; }
.ta-tab { padding: 0.7rem 1.4rem; font-size: 1.3rem; border: 1px solid #eaeaea; border-radius: 0.8rem; background: #fff; cursor: pointer; color: #4b5563; }
.ta-tab.active { background: #2563eb; color: #fff; border-color: #2563eb; }
.ta-manage-content { background: #fff; border: 1px solid #eaeaea; border-radius: 1.2rem; padding: 2.4rem; }
.ta-manage-card { display: flex; flex-direction: column; gap: 1rem; padding: 1.8rem; border: 1px solid #eaeaea; border-radius: 1.2rem; background: #fff; }
.ta-manage-card-title { font-size: 1.6rem; font-weight: 700; color: #111827; }
.ta-manage-card-desc { font-size: 1.3rem; color: #6b7280; }
.ta-btn-primary { padding: 0.8rem 1.6rem; font-size: 1.3rem; font-weight: 500; color: #fff; background: #2563eb; border: none; border-radius: 0.8rem; cursor: pointer; width: fit-content; }
</style>
