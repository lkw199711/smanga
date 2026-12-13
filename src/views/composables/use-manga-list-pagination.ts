import { computed, shallowRef, watch, type Ref } from 'vue'
import { mangaListTitlePreference } from '@/store'
import { themeListKeys } from '@/views/stores/list-state'
import { useAutoPageSize, type AutoPageSizeMeasurement } from './use-auto-page-size'
import { useThemeListPagination } from './use-list-state'

function pixels(value: number) {
  return Math.round(value * 10) / 10
}

export function useMangaListPagination(
  mediaId: Ref<number>,
  grid: Ref<HTMLElement | null>,
  gridStart: Ref<HTMLElement | null>,
  gridEnd: Ref<HTMLElement | null>,
) {
  const measurement = shallowRef<AutoPageSizeMeasurement>()
  const { autoPageSize, measurementReady, automaticTitleLines } = useAutoPageSize(grid, {
    kind: 'manga',
    layoutHeader: gridStart,
    layoutFooter: gridEnd,
    mangaTitlePreference: mangaListTitlePreference,
    preferMeasuredRowHeight: true,
    useLayoutViewport: true,
    onMeasure: (result) => { measurement.value = result },
  })
  const pagination = useThemeListPagination(
    computed(() => themeListKeys.manga(mediaId.value)),
    'manga',
    autoPageSize,
  )
  let previousLog = ''

  watch([mediaId, measurement, pagination.pageSize], ([id, result, requestedPageSize]) => {
    if (!result) return

    let details: Record<string, string | number | null> = {
      '媒体库 ID': id,
      '分页模式': result.mode === 'fixed' ? '固定设置' : '自动测量',
      '请求每页条数': requestedPageSize,
      '每页条数来源': requestedPageSize !== result.pageSize
        ? '列表已有的分页容量'
        : result.mode === 'fixed' ? '用户的固定设置' : '自动容量',
    }

    if (result.mode === 'fixed') {
      details['设置的每页条数'] = result.pageSize
    } else {
      const threeRowsHeight = result.rowHeight * 3 + result.rowGap * 2
      details = {
        ...details,
        '一行列数': result.columns,
        '可容纳行数': result.rows,
        '计算每页条数': result.calculatedPageSize,
        '采用的自动容量': result.pageSize,
        '自动容量上限': result.maxPageSize,
        '视口高度(px)': pixels(result.viewportHeight),
        '列表可用区域上沿(px)': pixels(result.layoutTop),
        '列表可用区域下沿(px)': pixels(result.layoutBottom),
        '扣除底栏前的高度(px)': pixels(result.layoutHeight),
        '底部导航预留(px)': pixels(result.navHeight),
        '分页器预留(px)': pixels(result.pagerReserve),
        '可用于卡片的高度(px)': pixels(result.usableHeight),
        '容器宽度(px)': pixels(result.listWidth),
        '单张卡片宽度(px)': pixels(result.cardWidth),
        '预估行高(px)': pixels(result.estimatedRowHeight),
        '实测最大行高(px)': result.measuredRowHeight ? pixels(result.measuredRowHeight) : null,
        '采用行高(px)': pixels(result.rowHeight),
        '行高来源': result.measuredRowHeight ? '已渲染卡片' : '封面比例加文字预留',
        '行间距(px)': pixels(result.rowGap),
        '三行需要(px)': pixels(threeRowsHeight),
        '距离三行还差(px)': pixels(Math.max(0, threeRowsHeight - result.usableHeight)),
      }
    }

    const signature = JSON.stringify(details)
    if (signature === previousLog) return
    previousLog = signature
    const summary = result.mode === 'fixed'
      ? '固定容量'
      : `${result.columns} 列 × ${result.rows} 行`
    console.info(`[漫画列表容量] ${summary}，请求每页 ${requestedPageSize} 条`, details)
  }, { flush: 'post' })

  return { ...pagination, measurementReady, automaticTitleLines }
}
