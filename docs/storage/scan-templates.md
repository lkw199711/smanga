# 自定义扫描模板

扫描模板决定 Smanga 如何从一条媒体库路径识别漫画和章节。目录结构统一时，从 **自动推荐** 开始。混合连载、单行本或存在额外分类层级的目录，可以为该路径配置自定义规则。

## 计算层级

以扫描目录的下一层为 `0`。

| 扫描根目录下的结构 | 漫画层级 | 章节层级 |
| --- | --- | --- |
| `漫画/章节/图片` | `0` | `1` |
| `分类/漫画/章节/图片` | `1` | `2` |
| `漫画/图片` | `0` | `singleChapter: true` |

开启 `singleChapter` 时，漫画目录本身作为一章，省略 `chapterIndex`。

## 单一目录结构示例

如果扫描根下统一使用 `分类/漫画/章节/图片`，可使用一条规则。

```json
{
  "version": 1,
  "strategy": "single",
  "rules": [
    {
      "id": "category",
      "label": "分类下的连载漫画",
      "mangaIndex": 1,
      "chapterIndex": 2
    }
  ]
}
```

## 混合目录示例

下例用于 `连载/漫画名/章节名/图片` 和 `单行本/漫画名/图片`。`directoryInclude` 匹配目录，`strategy: "mixed"` 允许同时使用两条规则。

```json
{
  "version": 1,
  "strategy": "mixed",
  "rules": [
    {
      "id": "serial",
      "label": "连载",
      "directoryInclude": "连载",
      "mangaIndex": 1,
      "chapterIndex": 2,
      "priority": 200
    },
    {
      "id": "single",
      "label": "单行本",
      "directoryInclude": "单行本",
      "mangaIndex": 1,
      "singleChapter": true,
      "priority": 100
    }
  ]
}
```

`strategy: "single"` 使用第一条规则。`mixed` 的识别结果重叠时，先比较匹配度，再比较 `priority`。

## 规则字段

| 字段 | 写法 |
| --- | --- |
| `version` | 固定为 `1` |
| `strategy` | `single` 或 `mixed` |
| `rules` | 1～20 条规则 |
| `id` | 每条规则唯一，最多 64 字符，使用字母、数字、下划线和短横线 |
| `label` | 可选，在页面和报告中显示，默认使用 `id` |
| `mangaIndex` | 漫画目录的层级，范围 0～8 |
| `chapterIndex` | 多章结构使用，须大于漫画层级，最大为 9 |
| `singleChapter` | 为 `true` 时将漫画目录作为一章 |
| `directoryInclude`、`directoryExclude` | 可选，使用 JavaScript 正则匹配漫画完整路径 |
| `priority` | 可选，冲突优先级，范围 0～10000 |

配置最大 64 KB。若保存或试扫描提示格式错误，按错误字段检查 JSON、重复规则 ID、层级和正则。

## 试扫描后保存

1. 在 **媒体库管理** 中打开目标媒体库的路径设置，将扫描模板设为 **自定义模板规则**。
2. 填写模板，使用 **试扫描** 核对漫画数、章节数、跳过项和警告。
3. 保存路径配置，然后执行 **扫描**，核对导入结果。

<GuideImage :src="customTemplate" :width="798" :height="457" alt="扫描模板选择自定义模板规则，下方填写模板规则 JSON" caption="选择「自定义模板规则」后填写 JSON，再做试扫描" />

::: warning 重新扫描
重扫会重新识别整条路径，不复用未变化的扫描结果。正式扫描会根据发现结果更新索引，确认目录、过滤规则和试扫描结果后再提交。 [扫描与更新](./scanning.md)
:::

## 元数据识别

路径的**元数据识别**设置决定扫描时检查哪些来源。可用来源包括 Smanga 元数据、`series.json` 和 ComicInfo。开启多个来源时，可以在高级配置中通过 `precedence` 指定优先次序，指定的来源需要同时出现在 `sources` 中。

修改元数据文件后，已入库漫画可以使用 **刷新元数据**。新增章节或改变目录结构时，从路径管理提交 **扫描**。

### 元数据高级配置

```json
{
  "version": 1,
  "sources": ["smanga", "series-json", "comicinfo"],
  "precedence": ["smanga", "series-json", "comicinfo"],
  "overwriteExisting": false,
  "maxFileBytes": 1048576
}
```

`sources` 为空数组时跳过元数据读取。`overwriteExisting` 控制是否覆盖已入库数据，`maxFileBytes` 限定单个元数据文件大小，范围为 1024～10485760 字节。`.smanga` 和 `series.json` 用于漫画级信息，扫描器也会识别章节压缩包内的 `ComicInfo.xml`。

### 复用和回退

模板和元数据高级配置按路径保存。需要复用时，可复制 JSON 到另一条路径并重新试扫描。**服务器设置**中的 `template-v2` 支持自动混合目录识别，`template-v1` 的自动模式为整条路径选一个模板。启用 `legacy` 会使用旧扫描器。

<script setup>
import GuideImage from '../.vitepress/theme/GuideImage.vue'
import customTemplate from '../images/guides/smanga-scan-template.png'
</script>
