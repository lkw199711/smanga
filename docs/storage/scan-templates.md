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

## 试扫描后保存

1. 在 **媒体库管理** 中打开目标媒体库的路径设置，将扫描模板设为 **自定义模板规则**。
2. 填写模板，使用 **试扫描** 核对漫画数、章节数、跳过项和警告。
3. 保存路径配置，然后执行 **扫描更新**。

::: warning 重新扫描
重新扫描会先清理这条路径下已入库的漫画记录。确认目录和识别结果后，再决定是否使用。
:::
