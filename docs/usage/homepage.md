# Homepage 仪表盘

已经使用 Homepage 管理自托管服务时，可以通过 `customapi` 小组件显示 Smanga 中的漫画、章节和阅读统计。

## 在 Smanga 配置访问密钥

Docker Compose 部署时，在 Smanga 服务的 `environment` 中加入 `HOMEPAGE_API_KEY` 并应用配置。原生服务可在其环境变量配置中设置同名变量。真实值使用自己生成的随机密钥。

```yaml
environment:
  HOMEPAGE_API_KEY: "replace-with-your-own-key"
```

统计接口地址是 `/homepage/statistic`。配置密钥后，可通过 `X-API-Key` 请求头、`Authorization: Bearer` 请求头或 `apikey` 查询参数鉴权。示例使用请求头，便于在地址中只保留服务路径。

## 配置 services.yaml

把下面片段放进 Homepage 的 `services.yaml`，替换域名和密钥。`url` 要使用 **Homepage 所在机器或容器** 能访问的 Smanga 地址。

```yaml
- 漫画:
    - Smanga:
        href: https://manga.example.com
        description: 漫画库
        widget:
          type: customapi
          url: https://manga.example.com/homepage/statistic
          method: GET
          refreshInterval: 30000
          headers:
            X-API-Key: replace-with-your-own-key
          display: list
          mappings:
            - field:
                data: manga_count
              label: 漫画
              format: number
            - field:
                data: chapter_count
              label: 章节
              format: number
            - field:
                data: today_views
              label: 今日阅读
              format: number
            - field:
                data: latest_manga
              label: 最新入库
```

保存后打开 Homepage。接口返回 `{ code, data, message }`，组件从 `data` 读取字段。 [Homepage Custom API 文档](https://gethomepage.dev/widgets/services/customapi/)

::: info 配图待补
建议截取 Homepage 的 Smanga 小组件，展示漫画数、章节数和今日阅读。截图可使用演示数据。
:::

## 可展示的字段

| 字段 | 含义 |
| --- | --- |
| `media_count`、`manga_count`、`chapter_count` | 媒体库、漫画和章节数 |
| `tag_count`、`user_count`、`collect_count`、`bookmark_count` | 标签、用户、收藏和书签数 |
| `history_count`、`today_views`、`week_views` | 阅读记录总数、今日和近 7 天阅读记录 |
| `latest_manga`、`latest_chapter` | 最新入库的漫画或章节名 |
| `latest_manga_time`、`latest_chapter_time`、`server_time` | 对应入库时间或服务器时间 |

组件提示 `401` 时，核对请求头的密钥和 Smanga 服务运行时加载的值。如果提示连接失败，从运行 Homepage 的机器检查地址和端口。
