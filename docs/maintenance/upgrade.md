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

退出 Smanga，备份旧安装目录的 `data` 文件夹。解压新版本，将备份复制到新安装目录的对应位置，再启动并验证已有媒体库。
