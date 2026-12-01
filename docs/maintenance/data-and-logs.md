# 应用数据与日志

Docker 部署的应用数据通常由宿主机路径映射到容器 `/data`。在 Compose 文件的 `volumes` 中查看左侧路径，备份、恢复和检查磁盘占用时都以那里为准。Windows 从应用安装目录附近的 `data` 开始检查。

## 数据目录里有什么

| 位置 | 用途 |
| --- | --- |
| `data/config` | Smanga 配置，包括 `smanga.json` |
| `data/db` | 默认 Docker SQLite 的数据库目录 |
| `data/poster`、`data/bookmark` | 媒体封面和书签图等资源 |
| `data/cache`、`data/compress` | 图片缓存和章节解压结果 |
| `data/logs` | 部署使用的应用或服务日志 |

漫画原文件通常有自己的目录映射，例如容器内的 `/manga` 或 `/vol02`。备份应用数据时，也要核对漫画目录的备份策略。使用外部数据库时，还要单独保存数据库备份。 [备份与升级](./upgrade.md)

## 找到最近一次出错的日志

在 Compose 项目目录运行以下命令。将 `smanga` 换成实际的 Compose 服务名。

```bash
docker compose ps
docker compose logs --tail=100 smanga
```

- 网页无法打开时，先查看服务是否运行，再看日志中的第一个启动错误。
- 只有某条路径失败时，先查看 [任务详情](./tasks.md#查看失败原因并重试)，记录时间、任务 ID 与出错提示，再用这段时间去查日志。
- 反馈问题时，同时说明 Smanga 版本、部署方式，以及哪个操作触发了错误。贴日志前移除账号、真实挂载路径和密钥。
