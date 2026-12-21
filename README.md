# Smanga

[![在线文档](https://github.com/lkw199711/smanga/actions/workflows/docs.yml/badge.svg?branch=electron)](https://lkw199711.github.io/smanga/)

Smanga 是一个自托管的漫画媒体库与阅读器，受 Emby 和 Plex 启发。部署后，可以把服务器、NAS 或已挂载网盘中的漫画整理成媒体库，在电脑、平板或手机的浏览器中阅读。

[在线文档](https://lkw199711.github.io/smanga/) · [Windows 下载与版本发布](https://github.com/lkw199711/smanga/releases) · [Docker Hub](https://hub.docker.com/r/lkw199711/smanga-nodejs) · [问题反馈](https://github.com/lkw199711/smanga/issues)

## 主要功能

- **媒体库与存储根**。一个媒体库可以包含多个本地或网盘目录，也可以复用同一个存储根。配置完成后可先试扫描，核对识别到的漫画与章节。
- **扫描与元数据**。支持连载、单行本、分类和混合目录，可扫描图片目录及常见漫画压缩包，并从 `.smanga`、`series.json` 和 `ComicInfo.xml` 读取元数据。
- **浏览与阅读**。支持漫画与章节搜索、单页、双页和条漫阅读，以及阅读进度、历史记录、书签和收藏。
- **多账号与扩展**。可按账号分配媒体库访问权限。支持通过 OPDS 订阅漫画库，也可通过 Homepage 查看漫画库统计。

## 选择安装方式

| 使用场景 | 安装指南 |
| --- | --- |
| Linux 或支持 Docker 的 NAS，使用内置 SQLite | [Docker Compose](https://lkw199711.github.io/smanga/start/docker.html) |
| 飞牛 fnOS，接入本地存储池或远程网盘 | [飞牛 fnOS 专用 Compose](https://lkw199711.github.io/smanga/start/fnos.html#飞牛专用-compose-示例) |
| Docker 部署，需要单独运行 PostgreSQL | [Compose 与 PostgreSQL](https://lkw199711.github.io/smanga/start/postgresql.html) |
| Windows 电脑 | [Windows 安装与更新](https://lkw199711.github.io/smanga/start/windows.html) |

### Docker Compose 快速开始

在准备长期保存应用数据的目录中保存下面的 `compose.yaml`。把 `/mnt/manga` 换成宿主机的漫画目录。映射右侧的 `/manga` 是稍后在 Smanga 里填写的扫描路径。

```yaml
services:
  smanga:
    image: lkw199711/smanga-nodejs:latest
    container_name: smanga
    ports:
      - "9797:9797"
    volumes:
      - ./data:/data
      - /mnt/manga:/manga
    environment:
      TZ: Asia/Shanghai
    restart: unless-stopped
```

在 Compose 文件所在目录启动服务。

```bash
docker compose up -d
docker compose logs --tail=100 smanga
```

打开 `http://服务器地址:9797`。如果出现初始化向导，选择 SQLite，按提示创建管理员，再用这个账号登录。已有实例可直接使用原账号。 [首次登录](https://lkw199711.github.io/smanga/start/#首次登录)

`./data` 保存配置、SQLite 数据库、封面等应用数据。升级前先备份这个目录。如果使用外部 PostgreSQL，也要单独备份数据库。 [备份与升级](https://lkw199711.github.io/smanga/maintenance/upgrade.html)

Docker Hub 拉取较慢时，可将 `image` 换成 `registry.cn-hangzhou.aliyuncs.com/lkw199711/smanga-nodejs:latest`。

### 飞牛 fnOS 与网盘

在飞牛 **Docker → Compose** 创建项目。安装指南提供完整的 Smanga 与 PostgreSQL 配置，可直接复制到飞牛。按机器实际情况保留 `/vol1:/vol1`、`/vol2:/vol2`、`/vol3:/vol3` 等本地存储池映射。 [飞牛专用 Compose](https://lkw199711.github.io/smanga/start/fnos.html#飞牛专用-compose-示例)

在 **文件管理 → 远程挂载** 中连好网盘。如果网盘原始路径位于 `/vol02` 下，在 Smanga 服务的 `volumes` 中加入以下映射，让这些网盘在容器内外使用相同的路径。

```yaml
volumes:
  - /vol02:/vol02
```

在 Smanga 里给每个网盘添加对应的完整存储根，例如 `/vol02/115-example`。添加媒体库时选择这个存储根，再填写其下的相对目录。 [获取原始路径与绑定存储根的图文指南](https://lkw199711.github.io/smanga/storage/network-drive.html)

### Windows

从 [GitHub Releases](https://github.com/lkw199711/smanga/releases) 下载 Windows ZIP，解压到准备长期使用的目录后启动。在媒体库里填写运行 Smanga 的电脑可访问的本地路径，例如 `D:\漫画`。 [Windows 安装与数据迁移](https://lkw199711.github.io/smanga/start/windows.html)

## 导入并阅读第一本漫画

1. 登录后打开 **新建媒体库**，填写名称并选择默认阅读方式。
2. 设置 **首个扫描路径**。Docker 中填写容器能访问的路径，例如 `/manga`。使用存储根时，选择存储根并填入相对目录。
3. 点击 **试扫描**，核对漫画与章节数量，再点击 **创建并扫描**。
4. 扫描任务完成后，从 **媒体库** 打开一部漫画并开始阅读。 [添加媒体库图文指南](https://lkw199711.github.io/smanga/storage/media-library.html)

| 想完成的操作 | 对应文档 |
| --- | --- |
| 整理连载、单行本与混合目录 | [漫画文件与目录结构](https://lkw199711.github.io/smanga/storage/file-layouts.html) · [自定义扫描模板与元数据](https://lkw199711.github.io/smanga/storage/scan-templates.html) |
| 查找漫画、切换阅读模式、找回进度 | [浏览与搜索](https://lkw199711.github.io/smanga/usage/browsing.html) · [阅读、书签与收藏](https://lkw199711.github.io/smanga/usage/reading.html) |
| 为不同账号分配媒体库 | [账号与媒体库权限](https://lkw199711.github.io/smanga/usage/accounts.html) |
| 在第三方阅读器添加 `/opds` 订阅 | [OPDS 订阅](https://lkw199711.github.io/smanga/usage/opds.html) |
| 将漫画库统计接入 Homepage | [Homepage 仪表盘](https://lkw199711.github.io/smanga/usage/homepage.html) |
| 检查扫描任务、容器日志和常见故障 | [任务管理](https://lkw199711.github.io/smanga/maintenance/tasks.html) · [应用数据与日志](https://lkw199711.github.io/smanga/maintenance/data-and-logs.html) · [常见问题](https://lkw199711.github.io/smanga/maintenance/troubleshooting.html) |

## 开发与文档

本仓库包含 Vue 前端、Docker 构建配置和文档源码。 [AdonisJS 后端](https://github.com/lkw199711/smanga-adonis) · [Windows 桌面壳](https://github.com/lkw199711/smanga-electron)

使用 Node.js 22.12 或更高版本。在仓库根目录创建 `.env.development.local`，把代理目标设为可访问的 Smanga 后端。下面以本机 Docker 实例为例。

```dotenv
VITE_APP_PROXY_HTTP_URL=http://127.0.0.1:9797/api
```

```bash
npm ci
npm run dev
```

按终端显示的地址打开前端，默认端口为 `8001`。

GitHub Actions 完整构建会从最新的正式 Android Release 读取 `smanga.apk`，校验 SHA-256 后将它内置到镜像。发布新版 APK 时，请将安装包命名为 `smanga.apk` 并上传到正式 Release。手动 Docker 构建默认使用 Dockerfile 中固定的版本，可用 `SMANGA_APK_URL` 和 `SMANGA_APK_DIGEST` 两个构建参数指定其他安装包。 [Android Releases](https://github.com/lkw199711/smanga-apk/releases)

Smanga 菜单中的 **在线文档** 会打开文档站。文档站源码位于 [docs/](./docs/)。使用 Node.js 24 和 pnpm，在仓库根目录运行以下命令预览文档。

```bash
pnpm --dir docs install --frozen-lockfile
pnpm --dir docs dev
```

运行 `pnpm --dir docs build` 会生成可自托管的静态文件，输出目录为 `docs/.vitepress/dist/self-hosted/`。也可从 **Smanga Docs** 工作流成功运行的 **Artifacts** 下载 `smanga-docs`，解压到静态站点根目录。 [文档构建与发布记录](https://github.com/lkw199711/smanga/actions/workflows/docs.yml)

## 版本与反馈

- 最新发布和 Windows 下载见 [GitHub Releases](https://github.com/lkw199711/smanga/releases)。
- 遇到问题或有功能建议，欢迎提交 [GitHub Issues](https://github.com/lkw199711/smanga/issues)。QQ 交流群为 `534086782`。 [Telegram 交流群](https://t.me/+FFgQ7AMIdrg2M2Y1) · [Telegram 发布频道](https://t.me/smangachannel)

本仓库使用 [GNU GPL v2](./LICENSE) 许可证。
