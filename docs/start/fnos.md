# 飞牛 fnOS 安装

在飞牛的 Docker 应用中创建 Compose 项目。下方是项目 README 中的飞牛示例，包含 Smanga、PostgreSQL、本地存储池和网盘映射。使用默认 SQLite 时，可改用 [Docker Compose 安装](./docker.md) 的单容器配置，并按本页说明调整目录映射。

## 创建 Compose 项目

1. 打开飞牛 **Docker → Compose → 新增项目**。
2. 填写项目名称，例如 `smanga`，选择要保存 Compose 项目的飞牛目录。
3. 在 **来源** 选择创建 Compose 文件并粘贴下方示例，也可以先保存为 `compose.yaml` 再上传。保存前修改数据库密码，并按实际存储池调整目录映射。

<GuideImage :src="composeProject" :width="670" :height="366" alt="飞牛创建项目表单，标出项目名称及保存路径，可在来源中选择上传或创建 Compose 文件" caption="在飞牛填写 Compose 项目名称、保存路径和配置来源" />

## 飞牛专用 Compose 示例

将两处 `replace-with-your-password` 换成同一个数据库密码。项目目录中的 `./data` 保存 Smanga 应用数据，`./postgres_lib` 保存数据库。

```yaml
services:
  postgres:
    image: postgres:18
    container_name: smanga-postgres
    environment:
      POSTGRES_DB: smanga
      POSTGRES_USER: smanga
      POSTGRES_PASSWORD: "replace-with-your-password"
    # 需要从 Compose 项目外连接数据库时，取消下两行的注释。
    # ports:
    #   - "9799:5432"
    volumes:
      - ./postgres_lib:/var/lib/postgresql
      - ./postgres_log:/var/log/postgresql
    restart: unless-stopped
    networks:
      - smanga-network

  smanga-nodejs:
    image: lkw199711/smanga-nodejs:latest
    container_name: smanga
    ports:
      - "9797:9797"
    environment:
      DB_TYPE: pgsql
      DB_HOST: postgres
      DB_PORT: "5432"
      DB_USERNAME: smanga
      DB_PASSWORD: "replace-with-your-password"
      DB_DATABASE: smanga
      WEB_PORT: "9797"
      PUID: "0"
      PGID: "0"
      TZ: Asia/Shanghai
    restart: unless-stopped
    depends_on:
      - postgres
    networks:
      - smanga-network
    volumes:
      - ./data:/data
      - /vol1:/vol1
      - /vol2:/vol2
      - /vol3:/vol3
      - /vol02:/vol02

networks:
  smanga-network:
    driver: bridge
```

## 映射漫画存储

- **本地存储池。** 按实际情况保留 `/vol1:/vol1`、`/vol2:/vol2`、`/vol3:/vol3`。例如漫画在 `/vol1/漫画`，保留 `/vol1:/vol1` 后，在 Smanga 中也填写 `/vol1/漫画`。
- **网盘。** 在飞牛 **文件管理 → 远程挂载** 中先挂载网盘。实际路径位于 `/vol02` 时，保留示例中的 `/vol02:/vol02`，这一条可覆盖该目录下已挂载的多个网盘。每个存储根填写对应网盘自己的完整路径，例如 `/vol02/115-example`。挂载在其他位置时，按自己的路径调整映射。

## 登录与导入

应用 Compose 配置，等待容器启动，然后访问 `http://飞牛地址:9797` 并按 [首次登录](./index.md#首次登录) 操作。需要确认飞牛上的原始路径时，打开带实拍截图的 [网盘根路径图文指南](../storage/network-drive.md)。

<GuideImage :src="runningContainer" :width="866" :height="104" alt="飞牛 Docker 容器列表中的 Smanga 容器及其状态图标" caption="在 Docker 容器列表确认 Smanga 已启动" />

使用飞牛终端时，可以执行 `docker compose ps` 检查两个服务的运行状态。通用环境的数据库配置见 [Compose 与 PostgreSQL](./postgresql.md)。

<script setup>
import GuideImage from '../.vitepress/theme/GuideImage.vue'
import composeProject from '../images/guides/fnos-compose-project.png'
import runningContainer from '../images/guides/fnos-container-running.png'
</script>
