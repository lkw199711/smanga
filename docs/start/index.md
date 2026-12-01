# 选择安装方式

Smanga 是一个自托管漫画阅读器。它从服务器能访问的目录扫描漫画，在浏览器里提供媒体库、章节和阅读进度。

| 运行环境 | 安装入口 |
| --- | --- |
| Linux 服务器或支持 Docker 的 NAS | [Docker Compose](./docker.md) |
| 飞牛 fnOS，漫画存在 NAS 或网盘 | [飞牛 fnOS](./fnos.md) |
| Windows 电脑 | [Windows](./windows.md) |

## 首次登录

1. 打开 Smanga。Docker 部署的默认端口是 `9797`。Windows 版启动后可以直接在应用窗口使用。
2. 全新安装使用默认用户名 `smanga`、密码 `smanga` 登录。已有部署使用你设置的账号。
3. 初次登录后，请修改默认密码，再从右上角点击 **新建媒体库**，或打开 **管理菜单 → 媒体库管理**。

接着按 [添加媒体库](../storage/media-library.md) 导入第一批漫画。漫画在网盘时，先完成 [网盘根路径](../storage/network-drive.md) 配置。
