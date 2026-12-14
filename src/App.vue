<template>
	<div class="main" id="app">
		<div class="view">
			<el-config-provider :locale="elLocale">
				<router-view />
			</el-config-provider>
			<ThemeAlertDialog />
		</div>
	</div>
</template>

<script lang="ts" setup>
import { global_set_json, Cookies } from '@/utils';
import { config, pageSizeConfig, userConfig } from '@/store';
import { useRoute } from 'vue-router';
import languages from '@/store/language';
import { computed, onBeforeUnmount, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { set_theme } from '@/style/theme';
import userApi from './api/account';
import useBrowseStore from './store/browse';
import { sessionStore } from '@/store/session';
import { preferencesStore } from '@/store/preferences';
import { normalizeMobileMangaTitleLines, normalizeTagMatchMode, normalizeUserConfigPayload } from '@/utils/user-config';
import ThemeAlertDialog from '@/views/components/theme-alert-dialog.vue';
import { readerCustomQuality, readerCustomWidth } from '@/utils/compression-estimate';
import { readerImagePreference, refreshReaderCompressionAvailability } from '@/utils/reader-image-quality';
import { useDarkUi } from '@/views/composables/use-dark-ui';


const route = useRoute();
const browse = useBrowseStore();
const { locale } = useI18n();
useDarkUi();


const elLocale = computed(() => {
	const index = userConfig.language;
	for (let i = 0; i < languages.length; i++) {
		if (languages[i].value === index) {
			return languages[i].components;
		}
	}
	return '';
});

// 此项必须在路由初始化前完成：Android 首屏可能是 /init 或 /login，
// 不能随着这些页面的业务初始化一同被跳过。
window.addEventListener('smanga-platform-ready', init_platform);
init_platform();
onBeforeUnmount(() => window.removeEventListener('smanga-platform-ready', init_platform));
sessionStore.hydrate();

let initializedToken = '';
// 首次直开首页时，路由 path 在导航完成前后都可能是 /。
watch([() => route.name, () => route.path], system_init, { immediate: true });

// 设置屏幕尺寸
set_screen_type();
window.addEventListener('resize', set_screen_type);

async function system_init() {
	if (!route.name || route.name === 'init' || route.name === '404') return;
	if (route.name === 't-login') {
		initializedToken = '';
		return;
	}

	const token = Cookies.getToken();
	if (token) void refreshReaderCompressionAvailability(token !== initializedToken);
	if (token && token === initializedToken) return;

	// 获取用户设置
	const loaded = await get_setting();
	if (!loaded) return;
	initializedToken = token;

	// 获取书签列表
	browse.load_bookmark_list();
}

function refreshCompressionOnFocus() {
	if (document.visibilityState === 'visible' && Cookies.getToken()) {
		void refreshReaderCompressionAvailability(true);
	}
}
document.addEventListener('visibilitychange', refreshCompressionOnFocus);
onBeforeUnmount(() => document.removeEventListener('visibilitychange', refreshCompressionOnFocus));

function init_platform() {
	// APK 的 WebView 在页面脚本加载前已设置 User-Agent；javaObj 可能稍后才注入。
	const bridge = (window as typeof window & { javaObj?: { edgeToEdge?: boolean } }).javaObj;
	const userAgent = navigator.userAgent;
	config.android = Boolean(bridge) || userAgent.includes('SmangaAPK');
	// 原生层关闭延伸模式时已经使用 statusBarsPadding，网页不再重复占位。
	config.androidTopSeat = config.android && bridge?.edgeToEdge !== false
		&& !userAgent.includes('SmangaAPKNativeTopInset');
}

/**
 * 设置屏幕尺寸
 */
function set_screen_type() {
	// const screen = window.screen.width;
	const screen = document.body.scrollWidth;

	// ElMessage(String(screen));
	if (screen < 390) {
		config.screenType = 'mini';
	} else if (screen < 768) {
		config.screenType = 'small';
	} else if (screen < 1200) {
		config.screenType = 'tablet';
	} else if (screen < 1920) {
		config.screenType = 'middle';
	} else if (screen < 2460) {
		config.screenType = 'large';
	} else if (screen < 4000) {
		config.screenType = '2k';
	} else {
		config.screenType = '4k';
	}

	// 设置移动端标识（768px 以下视为移动端）
	config.isMobile = screen < 768;

	// ElMessage(String(window.screen.width)+','+String(window.screen.height));
}

async function get_setting() {
	const res = await userApi.get_user_config();
	const configValue = normalizeUserConfigPayload(res);
	if (!configValue) return false;

	// 使用数据库用户设置，覆盖当前设置
	Object.assign(userConfig, configValue.userConfig, {
		mobileMangaTitleLines: normalizeMobileMangaTitleLines(configValue.userConfig.mobileMangaTitleLines),
		tagFilterMatchMode: normalizeTagMatchMode(configValue.userConfig.tagFilterMatchMode),
		readImageQuality: readerImagePreference(configValue.userConfig.readImageQuality),
		readImageCustomWidth: readerCustomWidth(configValue.userConfig.readImageCustomWidth),
		readImageCustomQuality: readerCustomQuality(configValue.userConfig.readImageCustomQuality),
	});
	Object.assign(pageSizeConfig, configValue.pageSizeConfig);

	preferencesStore.refreshLegacyValues();
	if (userConfig?.mangaPageSize != 0) {
		browse.mangaListPageSizeCache = preferencesStore.mangaPageSize;
	}
	if (userConfig?.chapterPageSize != 0) {
		browse.chapterListPageSizeCache = preferencesStore.chapterPageSize;
	}

	// 对于功能页面 优先从缓存中加载用户配置
	global_set_json('userConfig', userConfig);
	global_set_json('pageSizeConfig', pageSizeConfig);

	// 设置语言
	preferencesStore.setLanguage(userConfig.language);
	locale.value = userConfig.language;

	// 设置主题
	set_theme(userConfig.theme);

	return true;
}
</script>

<style lang="less">
.main {
	min-height: 100vh;
}
</style>
