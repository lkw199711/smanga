import { defineConfig } from 'vitepress'

export default defineConfig({
  lang: 'zh-CN',
  title: 'Smanga 文档',
  description: 'Smanga 的安装、网盘挂载、媒体库管理与阅读指南。',
  outDir: '.vitepress/dist/self-hosted',
  head: [['meta', { name: 'theme-color', content: '#1759d2' }]],
  themeConfig: {
    nav: [
      { text: '快速开始', link: '/start/', activeMatch: '^/start/' },
      { text: '存储与媒体库', link: '/storage/', activeMatch: '^/storage/' },
      { text: '日常使用', link: '/usage/', activeMatch: '^/usage/' },
      { text: '升级与排障', link: '/maintenance/', activeMatch: '^/maintenance/' },
    ],
    sidebar: [
      {
        text: '快速开始',
        items: [
          { text: '选择安装方式', link: '/start/' },
          { text: 'Docker Compose', link: '/start/docker' },
          { text: 'Compose 与 PostgreSQL', link: '/start/postgresql' },
          { text: '飞牛 fnOS', link: '/start/fnos' },
          { text: 'Windows', link: '/start/windows' },
        ],
      },
      {
        text: '存储与媒体库',
        items: [
          { text: '存储配置概览', link: '/storage/' },
          { text: '添加媒体库', link: '/storage/media-library' },
          { text: '网盘根路径', link: '/storage/network-drive' },
          { text: '漫画文件与目录结构', link: '/storage/file-layouts' },
          { text: '扫描与更新', link: '/storage/scanning' },
          { text: '自定义扫描模板', link: '/storage/scan-templates' },
        ],
      },
      {
        text: '日常使用',
        items: [
          { text: '阅读指南概览', link: '/usage/' },
          { text: '浏览与搜索漫画', link: '/usage/browsing' },
          { text: '阅读、书签与收藏', link: '/usage/reading' },
          { text: 'OPDS 订阅', link: '/usage/opds' },
          { text: 'Homepage 仪表盘', link: '/usage/homepage' },
          { text: '账号与媒体库权限', link: '/usage/accounts' },
        ],
      },
      {
        text: '升级与排障',
        items: [
          { text: '维护与排障概览', link: '/maintenance/' },
          { text: '备份与升级', link: '/maintenance/upgrade' },
          { text: '应用数据与日志', link: '/maintenance/data-and-logs' },
          { text: '常见问题', link: '/maintenance/troubleshooting' },
          { text: '任务管理', link: '/maintenance/tasks' },
        ],
      },
    ],
    outline: { label: '本页目录', level: [2, 3] },
    skipToContentLabel: '跳到正文',
    sidebarMenuLabel: '文档目录',
    returnToTopLabel: '返回顶部',
    darkModeSwitchLabel: '外观',
    lightModeSwitchTitle: '切换浅色模式',
    darkModeSwitchTitle: '切换深色模式',
    docFooter: { prev: '上一篇', next: '下一篇' },
    socialLinks: [{ icon: 'github', link: 'https://github.com/lkw199711/smanga' }],
    editLink: {
      pattern: 'https://github.com/lkw199711/smanga/edit/electron/docs/:path',
      text: '在 GitHub 编辑此页',
    },
    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: '搜索文档', buttonAriaLabel: '搜索文档' },
          modal: {
            displayDetails: '显示详细结果',
            resetButtonTitle: '清空搜索',
            backButtonTitle: '返回',
            noResultsText: '没有找到相关结果',
            footer: { selectText: '选择', navigateText: '切换', closeText: '关闭' },
          },
        },
      },
    },
  },
})
