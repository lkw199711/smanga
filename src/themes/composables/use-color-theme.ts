/**
 * useColorTheme
 * 统一封装"颜色主题(light/dark/其他配色)"的读取与切换逻辑，
 * 供 theme-a、theme-b 的桌面顶栏 & 移动端顶栏共享使用，
 * 避免每处重复实现持久化、set_theme 调用与响应式同步。
 *
 * 依赖：
 *  - preferences store 存储当前配色（'light' | 'dark' | 'grey' | ...）
 *  - 登录状态下同步写回服务端用户配置，保证刷新/换设备后仍使用上次选择
 */
import { computed, ref, watch } from 'vue'
import { userConfig } from '@/store'
import { set_theme } from '@/style/theme'
import { preferencesStore } from '@/store/preferences'
import { Cookies } from '@/utils'

/** 所有组件共享 preferences store 中的同一份响应式配色状态。 */
const activeColorTheme = computed(() => preferencesStore.colorTheme)

/** 记录上一次的亮色主题，用于从 dark 切回时恢复 */
const lastNonDarkTheme = ref<string>(activeColorTheme.value === 'dark' ? 'light' : activeColorTheme.value)
watch(activeColorTheme, (theme) => {
	if (theme !== 'dark') lastNonDarkTheme.value = theme
})

/**
 * 主题变更写回服务端。
 * 合并连续切换，未登录（登录页）时不发请求；失败只记录日志，本地已生效。
 */
let persistTimer: ReturnType<typeof setTimeout> | null = null
function persistTheme() {
	if (!Cookies.getToken()) return
	if (persistTimer) clearTimeout(persistTimer)
	persistTimer = setTimeout(() => {
		persistTimer = null
		import('@/api/account')
			.then(({ default: userApi }) => userApi.update_user_config({ userConfig }))
			.catch((error) => console.warn('[theme] 保存主题设置失败', error))
	}, 300)
}

/** 内部：设置并持久化主题 */
function commitTheme(value: string) {
	set_theme(value)
	userConfig.theme = value
	persistTheme()
}

/** 应用任意配色（下拉里的 light/dark/blue/...） */
export function applyColorTheme(value: string) {
	if (value !== 'dark') lastNonDarkTheme.value = value
	commitTheme(value)
}

/** 切换亮/暗（暗 ↔ 上一次的亮色主题） */
export function toggleDarkMode() {
	if (activeColorTheme.value === 'dark') {
		const target = lastNonDarkTheme.value || 'light'
		commitTheme(target)
	} else {
		lastNonDarkTheme.value = activeColorTheme.value
		commitTheme('dark')
	}
}

export function useColorTheme() {
	const isDarkMode = computed(() => activeColorTheme.value === 'dark')

	return {
		activeColorTheme,
		isDarkMode,
		toggleDarkMode,
		applyColorTheme,
	}
}
