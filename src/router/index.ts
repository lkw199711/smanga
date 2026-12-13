import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import useBrowseStore from '@/store/browse';
import ThemeLayout from '@/views/layout-wrapper.vue';
import ThemeBridge from '@/views/bridge.vue';
import LegacyReaderBridge from '@/views/legacy-reader-bridge.vue';
import LegacyMangaInfoBridge from '@/views/legacy-manga-info-bridge.vue';
import { url } from '@/api/index';
import { preferencesStore } from '@/store/preferences';
import { sessionStore } from '@/store/session';

import NProgress from 'nprogress';
import 'nprogress/nprogress.css';
NProgress.configure({
	easing: 'ease', // 动画方式
	speed: 500, // 递增进度条的速度
	showSpinner: false, // 是否显示加载ico
	trickleSpeed: 200, // 自动递增间隔
	minimum: 0.3, // 初始化时的最小百分比,
});

// 打开进度条
export const start = () => {
	NProgress.start();
};

// 关闭进度条
export const close = () => {
	NProgress.done();
};

// deploy 状态缓存：null=未检查，true=已部署，false=未部署
let deployChecked: boolean | null = null

const routes: RouteRecordRaw[] = [
	{
		path: '/init',
		name: 'init',
		meta: { sidebar: false, title: '初始化' },
		component: () => import('../views/theme-a/pages/init.vue'),
	},

	// 测试界面
	{
		path: '/test',
		name: 'test',
		meta: { sidebar: false },
		component: () => import('../views/test/index.vue'),
	},

	// UI 风格预览
	{
		path: '/ui-preview',
		name: 'ui-preview',
		meta: { sidebar: false, title: 'UI Preview' },
		component: () => import('../views/ui-preview/index.vue'),
	},
	{
		path: '/',
		component: ThemeLayout,
		meta: { sidebar: false },
		children: [
			{ path: '', name: 't-home', component: ThemeBridge, props: { page: 'home' }, meta: { title: '首页' } },
			{ path: 'media', name: 't-media-list', component: ThemeBridge, props: { page: 'media' }, meta: { title: '媒体库' } },
			{ path: 'manga-browser', name: 't-manga-browser', component: ThemeBridge, props: { page: 'manga-browser' }, meta: { title: '目录浏览' } },
			{ path: 'media/:mediaId', name: 't-manga-list', component: ThemeBridge, props: { page: 'manga-list' }, meta: { title: '漫画列表', mobileHeaderActions: 'full' } },
			{ path: 'manga/:mangaId', name: 't-manga-info', component: LegacyMangaInfoBridge, meta: { title: '漫画详情' } },
			{ path: 'manga/:mangaId/chapters', name: 't-chapter-list', component: ThemeBridge, props: { page: 'chapter-list' }, meta: { title: '章节列表' } },
			{ path: 'history', name: 't-history', component: ThemeBridge, props: { page: 'history' }, meta: { title: '历史', mobileHeaderActions: 'full' } },
			{ path: 'bookmark', name: 't-bookmark', component: ThemeBridge, props: { page: 'bookmark' }, meta: { title: '书签', mobileHeaderActions: 'full' } },
			{ path: 'collect', name: 't-collect', component: ThemeBridge, props: { page: 'collect' }, meta: { title: '收藏', mobileHeaderActions: 'full' } },
			{ path: 'search', name: 't-search', component: ThemeBridge, props: { page: 'search' }, meta: { title: '搜索', mobileHeaderActions: 'full' } },
			{ path: 'tags', name: 't-tag-list', component: ThemeBridge, props: { page: 'tag-list' }, meta: { title: '标签', mobileHeaderActions: true } },
			{ path: 'wiki', name: 't-wiki', component: ThemeBridge, props: { page: 'manage-wiki' }, meta: { title: '帮助文档' } },
			{ path: 'setting/user', name: 't-user-setting', component: ThemeBridge, props: { page: 'user-setting' }, meta: { title: '用户设置' } },
			{ path: 'setting/serve', name: 't-serve-setting', component: ThemeBridge, props: { page: 'serve-setting' }, meta: { title: '服务器设置' } },
			{ path: 'manage', name: 't-manage', component: ThemeBridge, props: { page: 'manage' }, meta: { title: '管理' } },
			{ path: 'manage/users', name: 't-manage-users', component: ThemeBridge, props: { page: 'manage-users' }, meta: { title: '用户管理' } },
			{ path: 'manage/media', name: 't-manage-media', component: ThemeBridge, props: { page: 'manage-media' }, meta: { title: '媒体库管理' } },
			{ path: 'manage/manga', name: 't-manage-manga', component: ThemeBridge, props: { page: 'manage-manga' }, meta: { title: '漫画管理' } },
			{ path: 'manage/chapters', name: 't-manage-chapters', component: ThemeBridge, props: { page: 'manage-chapters' }, meta: { title: '章节管理' } },
			{ path: 'manage/paths', name: 't-manage-paths', component: ThemeBridge, props: { page: 'manage-paths' }, meta: { title: '路径管理' } },
			{ path: 'manage/storage-roots', name: 't-manage-storage-roots', component: ThemeBridge, props: { page: 'manage-storage-roots' }, meta: { title: '存储根管理' } },
			{ path: 'manage/bookmarks', name: 't-manage-bookmarks', component: ThemeBridge, props: { page: 'manage-bookmarks' }, meta: { title: '书签管理' } },
			{ path: 'manage/tags', name: 't-manage-tags', component: ThemeBridge, props: { page: 'manage-tags' }, meta: { title: '标签管理' } },
			{ path: 'manage/compress', name: 't-manage-compress', component: ThemeBridge, props: { page: 'manage-compress' }, meta: { title: '解压管理' } },
			{ path: 'manage/jobs', name: 't-manage-jobs', component: ThemeBridge, props: { page: 'manage-jobs' }, meta: { title: '任务管理' } },
			{ path: 'manage/system-tools', name: 't-manage-system-tools', component: ThemeBridge, props: { page: 'manage-system-tools' }, meta: { title: '系统工具' } },
			{ path: 'manage/sync', name: 't-manage-sync', component: ThemeBridge, props: { page: 'manage-sync' }, meta: { title: '漫画同步' } },
			{ path: 'manage/share', name: 't-manage-share', component: ThemeBridge, props: { page: 'manage-share' }, meta: { title: '漫画分享' } },
			{ path: 'manage/p2p', name: 't-manage-p2p', component: ThemeBridge, props: { page: 'manage-p2p' }, meta: { title: 'P2P管理' } },
			{ path: 'manage/server', name: 't-manage-server', component: ThemeBridge, props: { page: 'manage-server' }, meta: { title: '服务器设置' } },
			{ path: 'manage/log', name: 't-manage-log', component: ThemeBridge, props: { page: 'manage-log' }, meta: { title: '系统日志', onlyAdmin: true } },
			{ path: 'manage/wiki', redirect: { name: 't-wiki' } },
		],
	},
	{
		path: '/login',
		name: 't-login',
		component: ThemeBridge,
		props: { page: 'login' },
		meta: { sidebar: false, title: '登录' },
	},
	{
		path: '/reader/:chapterId',
		name: 't-reader',
		// 主题页面暂时复用成熟的旧阅读器，避免每套皮肤维护一套阅读组件。
		component: LegacyReaderBridge,
		meta: { sidebar: false, title: '阅读' },
	},

	{ path: '/log', redirect: { name: 't-manage-log' } },
	// 404
	{
		path: '/404',
		name: '404',
		meta: { sidebar: false },
		component: () => import('../views/404/index.vue'),
	},
	{
		path: '/:pathMatch(.*)',
		redirect: '/404',
		meta: { sidebar: false },
	},
];

const router = createRouter({
	history: createWebHistory(),
	routes,
});

router.beforeEach(async (to) => {
	start();

	// 首次导航时检查部署状态
	if (deployChecked === null) {
		try {
			const res = await fetch(`${url}/deploy/status`)
			const json = await res.json()
			// 严格校验：只有 code=200 且 data.sql 存在才可信
			// data.sql.deploy 为原始值（0=未部署, 1=已部署）
			if (res.ok && json?.code === 200 && json?.data?.sql) {
				deployChecked = !!json.data.sql.deploy
			} else {
				close()
				if (to.name !== '404') return { name: '404' }
			}
		} catch {
			// 网络不可达
			close()
			if (to.name !== '404') return { name: '404' }
		}
	}

	// 未部署且不在 init 页 → 跳转；每次导航都拦截，防止未部署时软导航逃逸到其他页面。
	if (deployChecked === false && to.path !== '/init') {
		close()
		return '/init'
	}
	if (to.meta.onlyAdmin) {
		sessionStore.hydrate()
		if (!sessionStore.isAuthenticated) return { name: 't-login' }
		if (!sessionStore.isAdmin) return { name: 't-home' }
	}
});

router.afterEach((to) => {
	close();
	preferencesStore.refreshLegacyValues();
	sessionStore.hydrate();
	const browseStore = useBrowseStore();
	browseStore.route = to;
});

export default router;
