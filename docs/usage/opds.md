# OPDS 订阅

OPDS 让兼容的第三方阅读器直接浏览 Smanga 的媒体库。请先确认阅读器所在设备能正常访问你的 Smanga 地址。

## 添加订阅

1. 在第三方阅读器中选择 **添加 OPDS 目录**。
2. 将 Smanga 服务地址加上 `/opds`。例如网页地址是 `https://manga.example.com`，订阅地址就是 `https://manga.example.com/opds`。
3. 输入 Smanga 的用户名和密码，保存后打开目录。可见的媒体库取决于该账号的权限。

阅读器可使用媒体库、最新更新、收藏等目录。支持 OPDS-PSE 的客户端可以按页读取受支持的章节。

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

如果反向代理后的域名与应用识别出的地址不同，将 `baseUrl` 设为外部访问地址。收到 `401` 时，核对账号权限和密码，并检查代理是否将 `Authorization` 头转发给 Smanga。
