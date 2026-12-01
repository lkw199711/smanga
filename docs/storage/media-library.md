# 添加媒体库

媒体库可以收录一个或多个漫画目录。第一次导入时，先用一个结构清楚的小目录确认扫描结果，再添加其他路径。

## 准备目录

常见的连载结构按「漫画 → 章节 → 图片」组织。

```text
漫画/
└─ 示例连载/
   ├─ 第01话/
   │  ├─ 001.jpg
   │  └─ 002.jpg
   └─ 第02话/
      └─ 001.jpg
```

单行本可直接在漫画目录下存放图片，添加路径时选择与目录匹配的类型或扫描模板。连载与单行本混在同一路径时，先使用自动推荐，再按需要配置 [自定义扫描模板](./scan-templates.md)。

分类目录、单行本和压缩章节的更多示例见 [漫画文件与目录结构](./file-layouts.md)。

## 创建媒体库

1. 使用管理员账号登录，点击右上角的 **新建媒体库**，也可从 **管理菜单 → 媒体库管理 → 添加媒体库** 进入。
2. 填写名称，按当前表单选择阅读方式或方向，然后找到 **首个扫描路径**。目录的识别规则在扫描模板里配置。
3. 配置路径。使用本地绝对路径时，Linux 原生部署可以填 `/mnt/manga`，按照本手册配置的 Docker 部署可以填 `/manga`。使用 [存储根](./network-drive.md#添加存储根并绑定媒体库) 时，选择已启用的存储根，并填写其下的相对目录，例如 `漫画`。扫描存储根本身时填写 `.`。
4. 点击 **试扫描**，核对识别出的漫画和章节。确认后点击 **创建并扫描**，等待任务完成。
5. 打开 **媒体库**，选择一部漫画和一个章节，确认能够阅读。

<GuideImage :src="newLibrary" :width="798" :height="282" alt="Smanga 新建媒体库表单，标出名称和阅读方式" caption="填写媒体库名称及默认阅读方式" />

<GuideImage :src="firstPath" :width="798" :height="232" alt="首个扫描路径表单，标出示例容器目录 /manga 和试扫描按钮" caption="填写首个扫描路径并检查试扫描结果" />

## 给已有媒体库添加目录

进入 **媒体库管理**，在目标媒体库对应行点击 **路径 → 添加路径**。填写目录、选择扫描模板并保存。服务会为新路径提交首次扫描，可以在 [任务管理](../maintenance/tasks.md) 跟进。

如果其他用户看不到新建的媒体库，从 **用户管理** 给相应账号分配该库的访问权限。扫描异常时参考 [扫描与更新](./scanning.md) 和 [常见问题](../maintenance/troubleshooting.md)。

<script setup>
import GuideImage from '../.vitepress/theme/GuideImage.vue'
import newLibrary from '../images/guides/smanga-create-library.png'
import firstPath from '../images/guides/smanga-first-scan-path.png'
</script>
