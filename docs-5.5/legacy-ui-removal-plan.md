# Legacy 界面下线与新版路由去除 `/t` 计划

审计基线为前端提交 `7761310`。保留 A、B、D 三套新版皮肤，由新版接管站点根路径。下表按路由记录和 Git 已跟踪文件分别计数。

实施决定（2026-12-13）。直接移除 `/t` 与 `/t/...`，这些地址交由 404 兜底。原系统日志入口 `/log` 跳转到新版 `/manage/log`。Adonis 代码中未查到对前端 `/t` 地址的引用。

目录合并后，原 `src/themes` 的内容统一位于 `src/views`。A/B/D 皮肤与共用阅读器继续沿用各自的子目录。

| 项目 | 数量 | 处理 |
| --- | ---: | --- |
| 新版页面路由 | **32 条** | 30 条布局内页面、1 条独立登录页、1 条独立阅读页 |
| 新版布局和重定向记录 | **2 条** | 布局从 `/t` 迁到 `/`，`/t/manage/wiki` 的目标改为 `/wiki` |
| 旧版路由记录 | **49 条** | 下线旧路由树，涉及 41 条渲染页面与 8 条重定向记录 |
| 新旧目标地址冲突 | **10 个** | 由新版接管地址，已计入上面的路由 |
| 计划删除文件 | **75 个** | 旧页面目录 48 个、旧布局 6 个、专用依赖与素材 21 个 |
| 计划迁移文件 | **1 个** | 系统日志组件迁入新版管理区，单独计为移动 |

迁移前的路由表共 88 条记录。除上述 83 条，还有 `/init`、`/test`、`/ui-preview`、`/404` 与兜底重定向。独立预览按现有用途保留。[路由配置](../src/router/index.ts)

## 新版路由迁移表

建议先保留内部 `t-*` 路由名。现在的菜单选中态、页面标题、页头操作、列表恢复和阅读模式都通过这些名字判断，URL 迁移可以直接复用它们。[菜单配置](../src/views/constants/menu.ts) · [阅读状态](../src/store/browse.ts#L338)

| 序号 | 当前 URL | 目标 URL | 内部路由名 |
| ---: | --- | --- | --- |
| 1 | `/t` | `/` | `t-home` |
| 2 | `/t/media` | `/media` | `t-media-list` |
| 3 | `/t/manga-browser` | `/manga-browser` | `t-manga-browser` |
| 4 | `/t/media/:mediaId` | `/media/:mediaId` | `t-manga-list` |
| 5 | `/t/manga/:mangaId` | `/manga/:mangaId` | `t-manga-info` |
| 6 | `/t/manga/:mangaId/chapters` | `/manga/:mangaId/chapters` | `t-chapter-list` |
| 7 | `/t/history` | `/history` | `t-history` |
| 8 | `/t/bookmark` | `/bookmark` | `t-bookmark` |
| 9 | `/t/collect` | `/collect` | `t-collect` |
| 10 | `/t/search` | `/search` | `t-search` |
| 11 | `/t/tags` | `/tags` | `t-tag-list` |
| 12 | `/t/wiki` | `/wiki` | `t-wiki` |
| 13 | `/t/setting/user` | `/setting/user` | `t-user-setting` |
| 14 | `/t/setting/serve` | `/setting/serve` | `t-serve-setting` |
| 15 | `/t/manage` | `/manage` | `t-manage` |
| 16 | `/t/manage/users` | `/manage/users` | `t-manage-users` |
| 17 | `/t/manage/media` | `/manage/media` | `t-manage-media` |
| 18 | `/t/manage/manga` | `/manage/manga` | `t-manage-manga` |
| 19 | `/t/manage/chapters` | `/manage/chapters` | `t-manage-chapters` |
| 20 | `/t/manage/paths` | `/manage/paths` | `t-manage-paths` |
| 21 | `/t/manage/storage-roots` | `/manage/storage-roots` | `t-manage-storage-roots` |
| 22 | `/t/manage/bookmarks` | `/manage/bookmarks` | `t-manage-bookmarks` |
| 23 | `/t/manage/tags` | `/manage/tags` | `t-manage-tags` |
| 24 | `/t/manage/compress` | `/manage/compress` | `t-manage-compress` |
| 25 | `/t/manage/jobs` | `/manage/jobs` | `t-manage-jobs` |
| 26 | `/t/manage/system-tools` | `/manage/system-tools` | `t-manage-system-tools` |
| 27 | `/t/manage/sync` | `/manage/sync` | `t-manage-sync` |
| 28 | `/t/manage/share` | `/manage/share` | `t-manage-share` |
| 29 | `/t/manage/p2p` | `/manage/p2p` | `t-manage-p2p` |
| 30 | `/t/manage/server` | `/manage/server` | `t-manage-server` |
| 31 | `/t/login` | `/login` | `t-login` |
| 32 | `/t/reader/:chapterId` | `/reader/:chapterId` | `t-reader` |

布局父记录从 `/t` 移到 `/`，同址的首页子记录已计入表内。`/manage/wiki` 继续跳往 `/wiki`。碰撞地址为 `/`、`/login`、`/media`、`/manga-browser`、`/history`、`/bookmark`、`/collect`、`/search`、`/wiki`、`/manage`。[新版路由定义](../src/router/index.ts)

## 旧版路由清单

| 分组 | 页面路由 | 重定向记录 |
| --- | --- | --- |
| 登录、旧首页 | 2 条，`/login`、`/index` | 2 条，`/`、`/start` |
| 媒体与浏览 | 11 条，`/media-list`、`/parent-path-list`、`/manga-browser`、`/manga-list`、`/chapter-list`、`/history`、`/bookmark`、`/collect`、`/tag-list`、`/search`、`/manga-info` | 1 条，`/media` |
| 管理 | 12 条，`/account`、`/media-setting`、`/manga-setting`、`/path-setting`、`/storage-root-setting`、`/chapter-setting`、`/bookmark-setting`、`/tag-setting`、`/compress-setting`、`/jobs-setting`、`/manga-sync`、`/manga-share` | 1 条，`/manage` |
| 系统工具 | 1 条，`/directory-migration` | 1 条，`/system-tools` |
| P2P | 6 条，`/p2p-group`、`/p2p-share`、`/p2p-peers`、`/p2p-transfer`、`/tracker-group`、`/tracker-node` | 1 条，`/p2p` |
| 设置与帮助 | 4 条，`/user-setting`、`/serve-setting`、`/log`、`/wiki` | 1 条，`/setting` |
| 阅读 | 5 条，`/browse-view/flow`、`/browse-view/single`、`/browse-view/double`、`/browse-view/half`、`/browse-view/pdfView` | 1 条，`/browse-view` |
| **合计** | **41 条** | **8 条** |

### 下线前要接上的功能

- A/B/D 的管理首页仍硬编码了 `/account`、`/jobs-setting` 等旧路径。逐个按钮切换到新版管理路由，目录迁移工具的任务链接统一指向 `/manage/jobs`。[A](../src/views/theme-a/pages/manage.vue) · [B](../src/views/theme-b/pages/manage.vue) · [D](../src/views/theme-d/pages/manage.vue) · [目录迁移工具](../src/components/directory-migration-tool.vue)
- 系统日志迁入 `/manage/log`，由新版管理面板提供入口。级别筛选、分页和日志 API 继续使用，页面限管理员访问。[日志页面](../src/views/theme-a/pages/manage/log.vue) · [日志 API](../src/api/log.ts)
- 旧版次级目录入口由新版 `/manga-browser?mediaId=…&path=…` 承接。P2P 的六个页面由 `/manage/p2p` 的五个标签页承接，Tracker 群组和节点合并在一个标签页。旧版专属图表和榜单随旧首页下线，新首页提供统计卡、继续阅读和最近添加。[新版目录浏览](../src/views/pages/manga-browser.vue) · [新版 P2P](../src/views/theme-a/pages/manage/p2p.vue) · [新版首页](../src/views/theme-a/pages/home.vue)

## 删除文件清单

统计以 `git ls-files src/views src/layout` 的 115 个文件为起点，其中 `views` 107 个、`layout` 8 个。沿新版路由与独立页面的静态、动态 import、样式和资源引用追踪后，计划删除其中 54 个，拟迁移日志组件 1 个，其余 60 个留在原处。同时清理 21 个旧页面专用依赖与素材。测试夹具仍引用下列部分文件，须先迁移相关用例。[列表夹具](../tests/fixtures/list-pages.ts) · [搜索夹具](../tests/fixtures/search-pagination.ts) · [压缩夹具](../tests/fixtures/image-compression.ts)

<details>
<summary>旧页面与布局（54 个）</summary>

- `src/layout/browse.vue`
- `src/layout/components/browse-top.vue`
- `src/layout/components/logo.vue`
- `src/layout/components/sidebar.vue`
- `src/layout/components/top-nav.vue`
- `src/layout/index.vue`
- `src/views/bookmark-manage/index.vue`
- `src/views/bookmark/index.vue`
- `src/views/chapter-list/index.vue`
- `src/views/chapter-list/right-sidebar.vue`
- `src/views/chapter-manage/components/chapterModify.vue`
- `src/views/chapter-manage/index.vue`
- `src/views/collect/collect-store.ts`
- `src/views/collect/index.vue`
- `src/views/collect/tabs.vue`
- `src/views/compress-manage/index.vue`
- `src/views/directory-migration/index.vue`
- `src/views/history/index.vue`
- `src/views/index/index.vue`
- `src/views/jobs-manage/index.vue`
- `src/views/latest/index.vue`
- `src/views/login/index.vue`
- `src/views/manga-browser/index.vue`
- `src/views/manga-info/index.vue`
- `src/views/manga-list/index.vue`
- `src/views/manga-list/right-sidebar.vue`
- `src/views/manga-manage/components/mangaModify.vue`
- `src/views/manga-manage/index.vue`
- `src/views/manga-share/index.vue`
- `src/views/manga-sync/index.vue`
- `src/views/media-list/index.vue`
- `src/views/media-list/right-sidebar.vue`
- `src/views/media-manage/components/mediaEdit.vue`
- `src/views/media-manage/index.vue`
- `src/views/p2p-group/index.vue`
- `src/views/p2p-peers/index.vue`
- `src/views/p2p-share/index.vue`
- `src/views/p2p-transfer/index.vue`
- `src/views/parent-path-list/index.vue`
- `src/views/parent-path-list/right-sidebar.vue`
- `src/views/path-manage/index.vue`
- `src/views/search/index.vue`
- `src/views/serve-setting/index.vue`
- `src/views/storage-root-manage/index.vue`
- `src/views/tag-list/index.vue`
- `src/views/tag-list/tag-store.ts`
- `src/views/tag-manage/index.vue`
- `src/views/tracker-group/index.vue`
- `src/views/tracker-node/index.vue`
- `src/views/user-manage/index.vue`
- `src/views/user-setting/index.vue`
- `src/views/wiki/components/operation-cover.vue`
- `src/views/wiki/index.vue`
- `src/views/wiki/style/index.less`

</details>

<details>
<summary>旧版专用依赖与素材（21 个）</summary>

- `src/assets/banner/0.png`
- `src/assets/logo.png`
- `src/assets/logo2.png`
- `src/assets/smanga-logo.png`
- `src/components/chapter.vue`
- `src/components/charts/bar.vue`
- `src/components/charts/line.vue`
- `src/components/charts/list.vue`
- `src/components/charts/pie.vue`
- `src/components/manga.vue`
- `src/components/share.vue`
- `src/components/table-pager.vue`
- `src/store/search.ts`
- `src/store/top-layout.ts`
- `src/style/chapter-list.less`
- `src/style/login-bg.less`
- `src/style/manage.less`
- `src/style/manga-list.less`
- `src/style/right-sidebar.less`
- `src/type/compress.ts`
- `src/type/route.ts`

</details>

### 新版实际复用的文件

- 新版阅读页走 `src/views/legacy-reader-bridge.vue` 和 `src/views/legacy-reader/`，依赖 `src/views/browse-view/` 的 17 个文件。旧版阅读 URL 和旧外壳可以下线，五种阅读内容、书签、翻章、图片宽度和导航状态继续由共用阅读器提供。[阅读桥接层](../src/views/legacy-reader-bridge.vue) · [阅读状态](../src/store/browse.ts)
- 新版漫画详情走 `src/views/legacy-manga-info-bridge.vue` 和 `src/views/legacy-manga-info/index.vue`，依赖 `src/views/manga-info/` 的两个章节组件及 `use-manga-images.ts`。[漫画详情桥接层](../src/views/legacy-manga-info-bridge.vue) · [漫画详情实现](../src/views/legacy-manga-info/index.vue)
- 新版仍使用媒体库扫描预览和执行弹窗、P2P 清单弹窗、Wiki 存储根指南及七张配图，以及 `src/layout/components/` 的 `android-seat.vue` 和 `online-docs-link.vue`。[媒体库扫描](../src/views/components/media-library-create-dialog.vue) · [P2P 管理](../src/views/theme-a/pages/manage/p2p.vue) · [新版 Wiki](../src/views/theme-a/pages/manage/wiki.vue) · [移动端布局](../src/views/theme-a/layout/mobile.vue)

## 实施顺序

1. 补齐新版入口。迁移系统日志，对齐三套管理首页和目录迁移任务按钮，随旧首页清理专属图表。
2. 同步切换路由及站内导航。把新版布局移到 `/`，登录和阅读放到新版布局外，更新菜单、移动端底栏、封面卡片、阅读控制、登录成功和会话失效后的跳转。B/D 菜单按新根路径判断首页选中态，`App.vue` 在首页首次完成导航时拉取用户设置和书签。[应用初始化](../src/App.vue) · [API 跳转](../src/api/index.ts#L100) · [B 菜单](../src/views/theme-b/layout/sidebar.vue#L100) · [D 菜单](../src/views/theme-d/layout/index.vue#L317)
3. 删除 `/t` 与旧版路由树。`/tags` 和 `/test` 走各自的页面，旧 `/t` 地址和未知地址由 404 兜底。阅读页继续使用章节参数以及阅读模式等 query。[路由定义](../src/router/index.ts) · [阅读桥接层](../src/views/legacy-reader-bridge.vue)
4. 退役 Legacy 选项。移除路由守卫的旧版分支、设置页与顶栏切换入口以及新版提示中的旧版文案。读取历史 cookie 或 localStorage 时把 `smanga-theme=Legacy` 回退并写回为 `A`。保留 A/B/D、既有配色与会话数据，顶栏只做路由和皮肤选项所必需的调整。[主题偏好](../src/store/preferences.ts) · [旧偏好迁移](../src/utils/persistence.ts#L197) · [用户设置](../src/views/pages/user-setting.vue) · [前端界面约定](../AGENTS.md)
5. 改造列表、搜索和图片压缩三组浏览器夹具，迁移仍适用的断言，然后执行 75 个文件的删除清单。复查剩余引用，特别是 `browse` store 和 `t-reader` 路由名分支，现有共用阅读组件仍依赖它们。

## 验收

- 对 32 条新版地址使用真实路由配置验证匹配。直开与刷新 `/`、`/login`、含参数的媒体库、漫画详情和阅读页，核对 URL、页面组件、菜单高亮和页面标题。检查 `/log` 重定向、浏览器前进后退，以及 `/t` 和未知地址进入 404。
- 在首次部署、未登录、登录失效、保存了 Legacy 皮肤的旧浏览器和普通/管理员账号下检查导航。已登录用户直开首页需要拉取用户配置与书签。验证管理面板各按钮、日志筛选和 P2P 标签页。
- 验证 A/B/D 桌面与移动端，含 Android WebView。覆盖媒体库到漫画详情、继续阅读、书签跳页、五种阅读方式及翻章。
- 执行 `npm run build`、`npx --no-install vue-tsc --noEmit`、`npm run test:list-pages`、`npm run test:search-pagination` 和 `npm run test:image-compression`。检查部署环境对无前缀深链的 SPA 回退，Express 入口已有通用回退。[前端脚本](../package.json) · [Express 入口](../../smanga-express/index.js)
