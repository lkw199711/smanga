# 网盘根路径

存储根记录 Smanga 服务端可以读取的绝对目录。网盘需要先从飞牛、操作系统或挂载工具连接。媒体库绑定存储根后，扫描目录可以填写相对于存储根的路径。

下文以飞牛 fnOS 和 115 网盘为例。点击任一图片可查看原始尺寸，路径示例请换成自己的实际目录。

## 在飞牛找到挂载目录

1. 用创建挂载的飞牛账号打开 **文件管理 → 远程挂载**，找到 **115 生活**，打开并确认能看到要读取的文件夹。

   <GuideImage :src="remoteMounts" :width="580" :height="382" alt="先点击远程挂载，再找到 115 生活卡片" caption="在远程挂载中找到网盘" />

2. 右键点击网盘或准备作为存储根的文件夹，打开 **详细信息**，点击 **原始路径** 旁边的复制图标。

   <GuideImage :src="copyPath" :width="835" :height="248" alt="右键打开详细信息，在原始路径右侧点击复制图标" caption="从详细信息复制原始路径" />

如果界面只展示导航名称，可以在飞牛 SSH 终端运行 `findmnt -o TARGET,FSTYPE` 查看挂载点，再用 `ls -la` 核对目录。 [飞牛远程挂载与用户权限](https://help.fnnas.com/articles/v1/contact/user-role)

## Docker 映射 /vol02

在飞牛打开 **Docker → Compose → Smanga 项目 → YAML 配置**。网盘挂载在 `/vol02` 下时，在 Smanga 服务的 `volumes` 中添加这一项，再应用配置。

```yaml
volumes:
  - /vol02:/vol02
```

<GuideImage :src="dockerMapping" :width="660" :height="199" alt="飞牛 Docker 的 YAML 配置，volumes 下包含 /vol02:/vol02" caption="飞牛 Docker 的 YAML 配置节选" />

这条映射让 `/vol02` 下已经挂载的网盘在容器内外使用相同路径。在 Smanga 中填写各网盘自己的完整目录，例如 `/vol02/115-example`。如果网盘挂载在其他位置，使用对应的容器内目录。

在飞牛终端运行以下命令，确认容器能看到预期的漫画。将 `smanga` 和示例路径换成实际值。

```bash
docker exec smanga ls -la /vol02/115-example
```

如果容器启动后才连接或重新挂载网盘，先在飞牛文件管理确认能看到网盘，再重启 Smanga 容器并复查。 [Docker 目录映射文档](https://docs.docker.com/engine/storage/bind-mounts/)

## 添加存储根并绑定媒体库

打开 **管理菜单 → 存储根管理 → 新建存储根**。选择对应的网盘预设或 **自定义**。

<GuideImage :src="openStorageRoots" :width="948" :height="260" alt="依次点击管理菜单齿轮、存储根管理和新建存储根" caption="打开新建存储根表单" />

<GuideImage :src="selectPreset" :width="810" :height="357" alt="选择新建存储根表单中的 115 网盘预设" caption="选择与网盘匹配的预设" />

在 **当前挂载路径** 中填入 Smanga 服务能访问的完整目录。点击 **测试路径**，看到 **目录可访问** 后，勾选 **启用该存储根** 并保存。

<GuideImage :src="testPath" :width="820" :height="365" alt="填写挂载路径并测试，确认目录可访问后勾选启用，再点击保存" caption="测试路径、启用并保存" />

[添加媒体库](./media-library.md) 时，选择已保存的 **存储根**。例如存储根为 `/vol02/115-example`，实际漫画目录为 `/vol02/115-example/漫画`，在 **目录路径** 中填写 `漫画`。扫描整个存储根时填写 `.`。

<GuideImage :src="bindPath" :width="842" :height="437" alt="上方标出首个扫描路径的存储根和目录路径，下方展示已绑定的存储根及相对目录漫画" caption="填写相对目录，并在编辑路径中核对绑定结果" />

## 其他系统或挂载工具

- **Linux**。进入 Smanga 服务器上的挂载目录，运行 `pwd -P` 获取完整路径。
- **Windows**。用资源管理器打开挂载目录，按 `Alt+D` 再按 `Ctrl+C` 复制路径。使用映射盘符时，检查运行 Smanga 的 Windows 账号是否能访问。
- **OpenList、AList 或 WebDAV**。先通过系统或挂载工具将网盘映射成服务器上的目录，再把可读取的文件系统路径填入 Smanga。

挂载地址变化时，如果漫画目录的内部结构保持一致，可以修改已绑定的存储根路径。检测或扫描异常时，参见 [常见问题](../maintenance/troubleshooting.md)。

<script setup>
import GuideImage from '../.vitepress/theme/GuideImage.vue'
import remoteMounts from '../../src/views/wiki/assets/storage-root-guide/fnos-remote-mounts.png'
import copyPath from '../../src/views/wiki/assets/storage-root-guide/fnos-copy-mount-path.png'
import dockerMapping from '../../src/views/wiki/assets/storage-root-guide/fnos-docker-mapping.png'
import openStorageRoots from '../../src/views/wiki/assets/storage-root-guide/smanga-open-storage-roots.png'
import selectPreset from '../../src/views/wiki/assets/storage-root-guide/smanga-select-preset.png'
import testPath from '../../src/views/wiki/assets/storage-root-guide/smanga-test-storage-root.png'
import bindPath from '../../src/views/wiki/assets/storage-root-guide/smanga-bind-media-path.png'
</script>
