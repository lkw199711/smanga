# OPDS 订阅

Smanga 提供 OPDS 1.2 目录，兼容的第三方阅读器可以直接浏览媒体库、漫画和章节。请先确认阅读器所在设备能正常访问 Smanga 的服务地址。

## 添加订阅

1. 在第三方阅读器中选择 **添加 OPDS 目录**。
2. 将 Smanga 服务地址加上 `/opds`。例如网页地址是 `https://manga.example.com`，订阅地址就是 `https://manga.example.com/opds`。
3. 输入 Smanga 的用户名和密码，保存后打开目录。可见的媒体库取决于该账号的权限。

阅读器可使用媒体库、最新更新、收藏等目录。支持 OPDS-PSE 的客户端可以按页读取受支持的章节。

::: info 配图待补
建议截取一个实际使用的 OPDS 客户端，展示「添加目录」以及地址和用户名字段。截图使用示例地址，密码保持遮挡。
:::

## 检查服务端配置

支持此功能的版本默认启用 OPDS。Docker 对应的配置文件是 `/data/config/smanga.json`，Windows 在应用数据目录查找 `data/config/smanga.json`。在原有配置中检查 `opds` 节。

```json
{
  "opds": {
    "enabled": 1,
    "pageSize": 30,
    "baseUrl": ""
  }
}
```

`pageSize` 控制目录分页大小。如果反向代理后的域名与应用识别出的地址不同，将 `baseUrl` 设为客户端实际访问的服务根地址。

## 常用目录和下载

| 地址 | 用途 |
| --- | --- |
| `/opds` | 客户端填写的订阅入口 |
| `/opds/libraries` | 当前账号可访问的媒体库 |
| `/opds/latest`、`/opds/collects` | 最新更新和收藏目录 |
| `/opds/search?q=关键词` | 搜索，支持由客户端通过 OpenSearch 发现 |
| `/opds/chapter/:chapterId/download` | 下载章节，图片目录会打包为 CBZ |
| `/opds/chapter/:chapterId/page/:page` | OPDS-PSE 按页读取，可通过 `width` 参数请求缩放 |

PDF 章节可走下载入口。压缩包章节首次按页打开时可能需要解压，后续读取可以复用缓存。

## 排查订阅失败

- **提示 `401`。** 用同一账号登录 Smanga 网页核对账号和密码，再检查反向代理是否转发了 `Authorization` 请求头。
- **订阅可以打开，目录缺少某个媒体库。** 请管理员核对 [该账号的媒体库权限](./accounts.md)。
- **目录能打开，封面或章节链接指向别的地址。** 检查反向代理传入的域名与 `opds.baseUrl`。
- **只支持下载，点章节后无法在线翻页。** 检查阅读器是否支持 OPDS-PSE，或先下载章节再用阅读器打开。
