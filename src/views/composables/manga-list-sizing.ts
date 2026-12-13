import type { MangaTitleLines } from '@/utils/user-config'

export function visibleMobileNavHeight(layoutBottom?: number) {
  const nav = document.querySelector<HTMLElement>('.sa-mobile-nav-bar, .sb-mobile-nav-bar, .sd-mobile-nav-bar')
  if (!nav) return 0
  const style = getComputedStyle(nav)
  if (style.display === 'none' || style.visibility === 'hidden') return 0
  const rect = nav.getBoundingClientRect()
  return Math.max(0, Math.min(rect.bottom, layoutBottom ?? rect.bottom) - rect.top)
}

export function countFittingRows(height: number, rowHeight: number, rowGap: number) {
  return Math.max(1, Math.floor((height + rowGap) / (rowHeight + rowGap)))
}

export function mangaCardRemSize(grid: Element, fallback: number) {
  // A browser's minimum font size can differ from the rem used by layout.
  const ruler = grid.closest('.manga-list-controls')?.querySelector('.manga-list-controls__rem')
  return ruler?.getBoundingClientRect().height || fallback
}

export function estimateMangaRowHeight(cardWidth: number, rootFontSize: number, titleLines: MangaTitleLines) {
  // Covers use a 3:4 ratio. Reserve the title, chapter count and their margins.
  const lines = titleLines === 'all' ? 2 : titleLines
  const detailsHeight = 0.8 + lines * 1.3 * 1.35 + 0.4 + 1.2 * 1.35
  return cardWidth * 4 / 3 + detailsHeight * rootFontSize
}

export function fitMangaTitleLines(cardWidth: number, rootFontSize: number, height: number, rowGap: number): 1 | 2 {
  const oneLineRows = countFittingRows(height, estimateMangaRowHeight(cardWidth, rootFontSize, 1), rowGap)
  const twoLineRows = countFittingRows(height, estimateMangaRowHeight(cardWidth, rootFontSize, 2), rowGap)
  return twoLineRows < oneLineRows ? 1 : 2
}
