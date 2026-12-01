# 飞牛 fnOS 安装

在飞牛的 Docker 应用中创建 Compose 项目，并用 [Docker Compose](./docker.md) 的示例作为起点。将 `./data` 放到要长期保留的存储空间，确保重建容器后仍能访问应用数据。

## 创建 Compose 项目

1. 打开飞牛 **Docker → Compose → 新增项目**。
2. 填写项目名称，例如 `smanga`，选择要保存 Compose 项目的飞牛目录。
3. 在 **来源** 选择上传已有的 Compose 文件，或选择创建并粘贴示例。保存前核对 `9797` 端口、`/data` 的映射和实际漫画目录。

<GuideImage :src="composeProject" :width="670" :height="366" alt="飞牛创建项目表单，标出项目名称及保存路径，可在来源中选择上传或创建 Compose 文件" caption="在飞牛填写 Compose 项目名称、保存路径和配置来源" />

## 映射漫画存储

- **漫画存在飞牛本地磁盘。** 将包含漫画的宿主机目录映射给容器，根据映射右侧填写 Smanga 的路径。
- **漫画存在网盘。** 在飞牛 **文件管理 → 远程挂载** 中先挂载网盘。实际路径位于 `/vol02` 时，在 Smanga 服务的 `volumes` 下加入这一条。

```yaml
volumes:
  - /vol02:/vol02
```

这条映射可以覆盖 `/vol02` 下已挂载的多个网盘。每个存储根填写对应网盘自己的完整目录，例如 `/vol02/115-example`。

## 登录与导入

应用 Compose 配置，等待容器启动，然后访问 `http://飞牛地址:9797` 并按 [首次登录](./index.md#首次登录) 操作。需要确认飞牛上的原始路径时，打开带实拍截图的 [网盘根路径图文指南](../storage/network-drive.md)。

<GuideImage :src="runningContainer" :width="866" :height="104" alt="飞牛 Docker 容器列表中的 Smanga 容器及其状态图标" caption="在 Docker 容器列表确认 Smanga 已启动" />

需要独立数据库时，可使用 [Compose 与 PostgreSQL](./postgresql.md) 的配置。

<script setup>
import GuideImage from '../.vitepress/theme/GuideImage.vue'
import composeProject from '../images/guides/fnos-compose-project.png'
import runningContainer from '../images/guides/fnos-container-running.png'
</script>
