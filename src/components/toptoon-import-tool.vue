<template>
  <section class="tt-tool">
    <form class="tt-form" @submit.prevent="preview" @input="dirty = true">
      <label>下载目录（Smanga 服务端可见）
        <input v-model.trim="form.sourcePath" required :disabled="busy" placeholder="/manga/gentleman/漫画名" />
      </label>
      <label>整理到目录（Smanga 服务端可写）
        <input v-model.trim="form.outputPath" required :disabled="busy" placeholder="填写绝对路径，将在其中创建漫画目录" @input="resetScanChoice" />
      </label>
      <div v-if="targets.length" class="tt-actions">
        <select v-model.number="shortcutTarget" :disabled="busy" aria-label="媒体库目录">
          <option :value="0" disabled>选择媒体库目录</option>
          <option v-for="target in targets" :key="target.id" :value="target.id">{{ target.label }}</option>
        </select>
        <button type="button" class="ta-btn-ghost" :disabled="busy || !shortcutTarget" @click="useLibraryDirectory">用作输出目录</button>
      </div>
      <label class="tt-check">
        <input v-model="form.scanAfterOrganize" type="checkbox" :disabled="busy" @change="resetScanChoice" />
        整理后扫描入库
      </label>
      <label v-if="form.scanAfterOrganize && scanOptions.length">入库媒体库路径
        <select v-model.number="form.pathId" :disabled="busy" @change="dirty = true">
          <option :value="0" disabled>选择匹配的媒体库路径</option>
          <option v-for="target in scanOptions" :key="target.id" :value="target.id">{{ target.label }}</option>
        </select>
      </label>
      <p v-else-if="form.scanAfterOrganize" class="tt-hint">预检时根据整理目录匹配媒体库路径。</p>
      <p v-else class="tt-hint">输出到媒体库范围内时，定时扫描仍可能发现新漫画。</p>
      <label>顶通作品目录链接
        <input v-model.trim="form.url" type="url" :disabled="busy" placeholder="https://www.toptoon.net/comic/epList/…" />
      </label>
      <details>
        <summary>离线来源与工作目录</summary>
        <label>顶通作品目录 HTML
          <textarea v-model="form.html" rows="3" :disabled="busy" placeholder="粘贴已保存的作品目录页源码" />
          <input type="file" accept=".html,.htm,text/html" :disabled="busy" @change="selectHtml" />
        </label>
        <label>已整理对照目录
          <input v-model.trim="form.referencePath" :disabled="busy" placeholder="用于读取离线元数据、已知页数及官方封面" />
        </label>
        <label>工作目录
          <input v-model.trim="form.workPath" :disabled="busy" placeholder="默认使用下载目录下的 .smanga/work" />
        </label>
      </details>
      <label class="tt-check">
        <input v-model="form.downloadAppendix" type="checkbox" :disabled="busy" />
        整理任务中下载缺少的免费後記（服务端需配置 TOPTOON_COOKIE）
      </label>
      <div class="tt-actions">
        <button class="ta-btn-primary" :disabled="busy || !form.sourcePath || !form.outputPath || (!form.url && !form.html && !form.referencePath)">
          {{ busy && !submitting ? '正在检查或整理…' : '执行预检' }}
        </button>
        <button v-if="status && ['ready', 'failed'].includes(status.phase)" type="button" class="ta-btn-primary" :disabled="busy || dirty" @click="submit">
          {{ status.phase === 'failed' ? '重试整理' : '确认并整理' }}
        </button>
      </div>
    </form>

    <p v-if="error" class="tt-error" role="alert">{{ error }} <button v-if="id" class="ta-btn-ghost" type="button" @click="poll">刷新任务状态</button></p>
    <section v-if="status" class="tt-result" aria-live="polite">
      <h2>{{ status.title || '预检结果' }} · {{ phaseText[status.phase] }}</h2>
      <p v-if="status.target"><code>{{ status.target }}</code></p>
      <p v-if="queueState === 'pending'">正在等待后台任务执行。</p>
      <p v-else-if="status.phase === 'ready'">确认后开始下载素材、解码正文和打包。</p>
      <p v-else-if="status.phase === 'organizing' && status.stage">{{ stageText[status.stage] }}</p>
      <p v-if="status.phase === 'ready'">发布后{{ status.scanPathId ? '自动提交入库扫描' : '仅保存整理结果' }}。</p>
      <div v-if="status.scan" class="tt-actions" :class="{ 'tt-error': status.scan.phase === 'failed' }">
        <span>{{ scanText[status.scan.phase] }}</span>
        <span v-if="status.scan.issue">{{ status.scan.issue }}</span>
        <button v-if="status.scan.phase === 'failed'" type="button" class="ta-btn-ghost" :disabled="busy" @click="retryScan">重试入库</button>
      </div>
      <p v-if="status.historyCount !== undefined">历史封面 {{ status.historyCount }} 张</p>
      <p v-else-if="status.historyCandidateCount !== undefined">历史封面候选 {{ status.historyCandidateCount }} 张</p>
      <p v-if="status.estimatedOutputBytes !== undefined">章包约 {{ sizeLabel(status.estimatedOutputBytes) }}，临时工作副本最多约 {{ sizeLabel(status.estimatedWorkBytes ?? 0) }}</p>
      <p v-if="status.completed !== undefined">已整理 {{ status.completed }} / {{ status.chapters?.length || 0 }} 话</p>
      <ul v-if="status.issues?.length" class="tt-error"><li v-for="issue in status.issues" :key="issue">{{ issue }}</li></ul>
      <p v-if="dirty && status.phase !== 'done'">设置已修改，请重新预检。</p>
      <details v-if="status.chapters?.length" :open="status.phase === 'blocked' || status.phase === 'failed'">
        <summary>章节明细（{{ status.chapters.length }} 话，{{ status.chapters.filter(row => row.issues.length).length }} 话需处理）</summary>
        <div class="tt-table">
          <table>
            <thead><tr><th>官方章节</th><th>来源</th><th>实际 / 预期页数</th><th>检查结果</th></tr></thead>
            <tbody>
              <tr v-for="row in status.chapters" :key="row.id">
                <td>{{ row.title }}</td>
                <td>
                  <span>{{ row.sources.join('、') || '待匹配' }}</span>
                  <select v-if="status.localSources?.length && status.phase === 'blocked'" v-model="bindings[row.id]" :aria-label="`${row.title} 的本地章节`" :disabled="busy" @change="dirty = true">
                    <option value="">自动匹配</option>
                    <option v-for="source in status.localSources" :key="source" :value="source">{{ source }}</option>
                  </select>
                </td>
                <td>{{ row.pendingAppendix ? '待下载' : `${row.count} / ${row.expected ?? '无参照'}` }}
                  <input v-if="status.phase === 'blocked' && row.issues.length" v-model.number="expectedPages[row.id]" type="number" min="1" max="10000" :aria-label="`${row.title} 的预期页数`" placeholder="预期页数" :disabled="busy" @input="dirty = true" />
                </td>
                <td :class="{ 'tt-error': row.issues.length }">{{ row.issues.join('；') || (row.pendingAppendix ? '整理时下载後記' : '本地检查通过') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </section>
  </section>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { ajax } from '@/api'

const endpoint = 'system-tools/toptoon'
const activePlanKey = 'smanga.toptoon.activePlan'
const activeJobKey = 'smanga.toptoon.activeJob'
const phaseText = {
  queued: '等待预检', checking: '正在预检', blocked: '预检未通过', ready: '可整理',
  organizing: '正在整理', done: '整理完成', failed: '整理失败',
}
const stageText = { appendix: '下载後記', decoding: '校验正文图片', artwork: '准备封面与元数据', packing: '打包章节' }
const scanText = { queued: '等待入库扫描', scanning: '正在扫描入库', done: '已入库', failed: '入库失败' }
type ScanOption = { id: number; label: string; path: string }
type Status = {
  phase: keyof typeof phaseText
  stage?: keyof typeof stageText
  title?: string
  target?: string
  scanPathId?: number | null
  scanOptions?: ScanOption[]
  scan?: { phase: keyof typeof scanText; issue?: string }
  localSources?: string[]
  chapters?: { id: string; title: string; expected?: number; count: number; sources: string[]; issues: string[]; pendingAppendix?: boolean }[]
  issues?: string[]
  historyCandidateCount?: number
  historyCount?: number
  estimatedOutputBytes?: number
  estimatedWorkBytes?: number
  completed?: number
}

const form = reactive({ sourcePath: '', outputPath: '', scanAfterOrganize: false, pathId: 0, url: '', html: '', referencePath: '', workPath: '', downloadAppendix: false })
const targets = ref<ScanOption[]>([])
const scanOptions = ref<ScanOption[]>([])
const shortcutTarget = ref(0)
const expectedPages = reactive<Record<string, number | string>>({})
const bindings = reactive<Record<string, string>>({})
const status = ref<Status>()
const error = ref('')
const id = ref('')
const dirty = ref(false)
const requesting = ref(false)
const submitting = ref(false)
const jobId = ref('')
const queueState = ref('')
const scanning = computed(() => status.value?.scan?.phase === 'queued' || status.value?.scan?.phase === 'scanning')
const busy = computed(() => requesting.value || submitting.value || !!jobId.value || scanning.value || ['queued', 'checking', 'organizing'].includes(status.value?.phase || ''))
let timer: ReturnType<typeof setTimeout> | undefined
let disposed = false

function message(cause: any) {
  return cause?.response?.data?.message || cause?.message || '请求失败'
}

function sizeLabel(bytes: number) {
  return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GiB` : `${(bytes / 1024 ** 2).toFixed(1)} MiB`
}

function resetScanChoice() {
  form.pathId = 0
  scanOptions.value = []
  dirty.value = true
}

function useLibraryDirectory() {
  const target = targets.value.find(item => item.id === shortcutTarget.value)
  if (!target) return
  form.outputPath = target.path
  resetScanChoice()
  if (form.scanAfterOrganize) form.pathId = target.id
}

async function selectHtml(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (file.size > 900000) { error.value = '目录 HTML 文件超过大小限制'; return }
  form.html = await file.text()
  dirty.value = true
}

function clearActiveJob() {
  jobId.value = ''
  queueState.value = ''
  sessionStorage.removeItem(activeJobKey)
}

async function poll() {
  const planId = id.value
  if (!planId || disposed) return
  clearTimeout(timer)
  try {
    const response = await ajax.get<{ data: Status | null; queueState?: string }>(`${endpoint}/${planId}`, {
      params: { jobId: jobId.value || undefined, allowMissing: 'true' },
    })
    if (disposed || id.value !== planId) return
    if (!response.data.data) {
      id.value = ''
      status.value = undefined
      error.value = ''
      scanOptions.value = []
      sessionStorage.removeItem(activePlanKey)
      clearActiveJob()
      return
    }
    queueState.value = response.data.queueState || ''
    if (jobId.value && queueState.value !== 'pending' && queueState.value !== 'running') {
      clearActiveJob()
    }
    status.value = response.data.data
    const phase = status.value?.phase
    error.value = ''
    if (jobId.value || scanning.value || phase === 'queued' || phase === 'checking' || phase === 'organizing') {
      timer = setTimeout(poll, 1800)
    }
  } catch (cause) {
    if (!disposed && id.value === planId) error.value = message(cause)
  }
}

async function preview() {
  clearTimeout(timer)
  error.value = ''
  requesting.value = true
  try {
    const response = await ajax.post(`${endpoint}/preview`, {
      ...form, url: form.url || undefined, html: form.html || undefined,
      pathId: form.scanAfterOrganize && form.pathId ? form.pathId : undefined,
      referencePath: form.referencePath || undefined, workPath: form.workPath || undefined,
      bindings: Object.fromEntries(Object.entries(bindings).filter(([, value]) => value)),
      expectedPages: Object.fromEntries(Object.entries(expectedPages).filter(([, value]) => typeof value === 'number' && value > 0)),
    }, { timeout: 45_000 })
    clearActiveJob()
    id.value = response.data.data.id
    sessionStorage.setItem(activePlanKey, id.value)
    dirty.value = false
    status.value = response.data.data.status || { phase: 'queued' }
    scanOptions.value = status.value?.scanOptions || []
    form.pathId = status.value?.scanPathId || 0
    if (status.value?.phase === 'queued') await poll()
  } catch (cause) { error.value = message(cause) }
  finally { requesting.value = false }
}

async function submit() {
  if (!id.value || dirty.value) return
  clearTimeout(timer)
  error.value = ''
  submitting.value = true
  try {
    const response = await ajax.post(`${endpoint}/${id.value}`)
    jobId.value = String(response.data.data.jobId)
    sessionStorage.setItem(activeJobKey, jobId.value)
    await poll()
  } catch (cause) { error.value = message(cause) }
  finally { submitting.value = false }
}

async function retryScan() {
  if (!id.value || status.value?.scan?.phase !== 'failed' || busy.value) return
  submitting.value = true
  error.value = ''
  try {
    await ajax.post(`${endpoint}/${id.value}/scan`)
    status.value.scan = { phase: 'queued' }
    await poll()
  } catch (cause) { error.value = message(cause) }
  finally { submitting.value = false }
}

onMounted(async () => {
  id.value = sessionStorage.getItem(activePlanKey) || ''
  jobId.value = id.value ? sessionStorage.getItem(activeJobKey) || '' : ''
  if (id.value) void poll()
  try { targets.value = (await ajax.get(`${endpoint}/targets`)).data.data }
  catch { targets.value = [] }
})
onUnmounted(() => { disposed = true; clearTimeout(timer) })
</script>

<style scoped>
.tt-tool, .tt-form, .tt-result { display: grid; gap: 14px; }
.tt-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.tt-result h2 { margin: 0; }
.tt-hint { margin: 0; }
.tt-form, .tt-result { padding: 18px; border: 1px solid color-mix(in srgb, currentColor 18%, transparent); border-radius: 12px; }
.tt-form label { display: grid; gap: 5px; }
.tt-form details label { margin-top: 12px; }
.tt-form .tt-check { display: flex; align-items: center; flex-wrap: wrap; }
.tt-form input:not([type='checkbox']), .tt-form select, .tt-form textarea, .tt-table input, .tt-table select {
  padding: 8px; color: inherit; background: var(--ta-card, transparent); border: 1px solid color-mix(in srgb, currentColor 25%, transparent); border-radius: 6px;
}
select option { color: CanvasText; background: Canvas; }
.tt-table { overflow: auto; max-height: 540px; }
.tt-table table { width: 100%; border-collapse: collapse; text-align: left; }
.tt-table th, .tt-table td { padding: 8px; border-bottom: 1px solid color-mix(in srgb, currentColor 18%, transparent); vertical-align: top; }
.tt-table td > select, .tt-table td > input { display: block; max-width: 130px; margin-top: 5px; }
.tt-error { color: var(--el-color-danger, #e15b5b); }
</style>
