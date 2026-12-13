<template>
  <div class="tb-page">
    <h1>管理面板</h1>
    <div class="tb-card">
      <div class="tb-grid">
        <button class="tb-btn" @click="go('/manage/users')">用户管理</button>
        <button class="tb-btn" @click="go('/manage/media')">媒体库管理</button>
        <button class="tb-btn" @click="go('/manage/manga')">漫画管理</button>
        <button class="tb-btn" @click="go('/manage/chapters')">章节管理</button>
        <button class="tb-btn" @click="go('/manage/paths')">路径管理</button>
        <button class="tb-btn" @click="go('/manage/storage-roots')">存储根管理</button>
        <button class="tb-btn" @click="go('/manage/bookmarks')">书签管理</button>
        <button class="tb-btn" @click="go('/manage/tags')">标签管理</button>
        <button class="tb-btn" @click="go('/manage/compress')">解压管理</button>
        <button class="tb-btn" @click="go('/manage/jobs')">任务管理</button>
        <button class="tb-btn" @click="go('/manage/system-tools')">系统工具</button>
        <button v-if="isAdmin" class="tb-btn" @click="go('/manage/log')">系统日志</button>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useRouter } from 'vue-router'
import { computed } from 'vue'
import { useSessionStore } from '@/store/session'

const router = useRouter()
const session = useSessionStore()
const isAdmin = computed(() => session.isAdmin)
function go(path: string) {
  router.push(path)
}
</script>
<style scoped>
h1{font-size:2rem;font-weight:700;margin:0 0 2rem;color:#1f2937}
.tb-card{background:rgba(255,255,255,0.8);border:1px solid rgba(0,0,0,0.1);border-radius:1.6rem;padding:6rem;text-align:center;box-shadow:0 0.8rem 3.2rem rgba(0,0,0,0.08)}
.tb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(18rem,1fr));gap:1.2rem}
.tb-btn{padding:1.2rem 1.6rem;background:rgba(255,255,255,1);border:1px solid rgba(0,0,0,0.1);border-radius:1.6rem;color:#1f2937;cursor:pointer;font-size:1.3rem;transition:all .15s;box-shadow:0 0.2rem 0.8rem rgba(0,0,0,0.05)}
.tb-btn:hover{background:#f9fafb;transform:translateY(-1px);box-shadow:0 0.4rem 1.2rem rgba(0,0,0,0.1)}
</style>
