# Docker Compose 安装

以下示例使用 Smanga Node.js 镜像和默认 SQLite 数据库。准备一个目录存放 `compose.yaml` 和 Smanga 数据，并确认宿主机能读取漫画目录。

## 创建 Compose 文件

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

- `./data:/data` 持久化 Smanga 的配置、数据库和应用数据。
- `/mnt/manga:/manga` 的左侧是宿主机目录，请换成自己的漫画目录。右侧是容器目录，稍后在 Smanga 里填写 `/manga`。
- 如果要指定服务账号，可在 `environment` 中设置 `PUID` 和 `PGID`，并让该账号能读取漫画目录、写入数据目录。
- 可使用阿里云镜像 `registry.cn-hangzhou.aliyuncs.com/lkw199711/smanga-nodejs:latest`，保持其余设置一致。

## 启动并打开网页

在 `compose.yaml` 所在目录执行：

```bash
docker compose up -d
docker compose logs -f smanga
```

看到服务开始监听 `9797` 后，在浏览器打开 `http://服务器地址:9797`。退出日志查看可按 `Ctrl+C`，容器会继续运行。

首次登录见 [选择安装方式](./index.md#首次登录)，下一步是 [添加媒体库](../storage/media-library.md)。使用飞牛时可继续看 [飞牛 fnOS](./fnos.md)。
