# Docker Compose 与 PostgreSQL

默认 [SQLite 部署](./docker.md) 适合把应用数据保存在同一个目录的安装。需要单独管理数据库时，可以让 Smanga 和 PostgreSQL 在同一个 Compose 项目中运行。以下步骤针对新建实例。

## 准备项目目录

在同一个目录创建 `compose.yaml` 和 `.env`。将 `.env` 中的示例值替换为自己生成的密码，数据库和 Smanga 会使用同一个值。

```dotenv
SMANGA_DB_PASSWORD=replace-with-a-generated-password
```

## 配置两个服务

```yaml
services:
  postgres:
    image: postgres:18
    environment:
      POSTGRES_USER: smanga
      POSTGRES_PASSWORD: "${SMANGA_DB_PASSWORD:?set SMANGA_DB_PASSWORD in .env}"
      POSTGRES_DB: smanga
    volumes:
      - ./postgres:/var/lib/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U smanga -d smanga"]
      interval: 5s
      timeout: 5s
      retries: 12
    restart: unless-stopped

  smanga:
    image: lkw199711/smanga-nodejs:latest
    depends_on:
      postgres:
        condition: service_healthy
    ports:
      - "9797:9797"
    environment:
      DB_TYPE: pgsql
      DB_HOST: postgres
      DB_PORT: "5432"
      DB_USERNAME: smanga
      DB_PASSWORD: "${SMANGA_DB_PASSWORD:?set SMANGA_DB_PASSWORD in .env}"
      DB_DATABASE: smanga
      TZ: Asia/Shanghai
    volumes:
      - ./data:/data
      - /mnt/manga:/manga
    restart: unless-stopped
```

- `postgres` 是同一 Compose 网络中的数据库服务名。Smanga 从容器内连接 `postgres:5432`。
- `./postgres` 保存 PostgreSQL 数据，`./data` 保存 Smanga 的应用数据。示例使用 PostgreSQL 18 的数据卷位置。 [PostgreSQL 镜像数据目录](https://github.com/docker-library/docs/blob/master/postgres/README.md#pgdata)
- 把 `/mnt/manga` 换成宿主机上的实际漫画目录，在 Smanga 中填写容器内的 `/manga`。使用飞牛网盘时，按 [飞牛 fnOS](./fnos.md) 添加实际映射。

## 启动和检查

```bash
docker compose config --quiet
docker compose up -d
docker compose ps
docker compose logs --tail=100 postgres smanga
```

打开 Smanga 的 `9797` 端口。如果出现初始化向导，选择 PostgreSQL，并填写示例对应的数据库主机、端口、用户名和库名，再测试连接。接下来按 [首次登录](./index.md#首次登录) 创建管理员或登录。

从已有 SQLite 实例切换时，请先备份数据库与应用数据。新接入的 PostgreSQL 会使用自己的数据库，已有记录需另行迁移。 [备份与升级](../maintenance/upgrade.md)
