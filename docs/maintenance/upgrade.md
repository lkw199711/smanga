# 备份与升级

升级前保存当前的数据、部署文件和镜像标签。有外部数据库时，单独备份数据库。

数据库、配置、封面和日志的位置见 [应用数据与日志](./data-and-logs.md)。

## Docker Compose

1. 如果使用 SQLite，先停止 Smanga 服务，再备份映射到容器 `/data` 的宿主机目录，同时保留 `compose.yaml` 和部署使用的环境配置。若使用 PostgreSQL，另外导出数据库并妥善保存。
2. 查看目标版本的 [发布说明](https://github.com/lkw199711/smanga/releases)，在 Compose 中选定要部署的镜像标签。
3. 在 Compose 文件所在目录拉取并应用更新。

```bash
docker compose pull
docker compose up -d
docker compose logs --tail=100
```

更新后登录验证已有媒体库、漫画读取和 [网盘根路径](../storage/network-drive.md)。回退时使用与旧版本匹配的数据备份和镜像。

## Windows

1. 退出 Smanga，从 [发布页](https://github.com/lkw199711/smanga/releases) 下载新版 `Smanga-Setup-版本号-x64.exe` 并运行。
2. 首次从 ZIP 版升级时，选择原先包含 `smanga-electron.exe` 和 `data` 文件夹的目录。以后安装程序会使用上次的安装位置。
3. 安装完成后打开 Smanga。已有 SQLite 数据库会先备份到安装目录的 `data/backups/sqlite`，再自动升级。登录后验证已有媒体库和阅读记录。

安装程序会保留已有的 `data` 和 `.env`。继续使用便携 ZIP 版时，可以退出 Smanga 后备份 `data`，将新版 ZIP 解压到新位置，再复制备份和已有的 `.env`。
