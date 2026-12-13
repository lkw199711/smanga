import {
	nextTick,
	onBeforeUnmount,
	onMounted,
	ref,
	toValue,
	watch,
	type MaybeRefOrGetter,
	type Ref,
} from 'vue'
import { preferencesStore } from '@/store/preferences'
import type { MobileMangaTitleLines } from '@/utils/user-config'
import { countFittingRows, estimateMangaRowHeight, fitMangaTitleLines, mangaCardRemSize, visibleMobileNavHeight } from './manga-list-sizing'
import type { PageSizeKind } from './use-page-size'

export interface AutoPageSizeOptions {
	kind?: MaybeRefOrGetter<PageSizeKind>
	/** Header used to anchor the measurement before the list renders. */
	layoutHeader?: Ref<HTMLElement | null>
	/** In-flow footer below the grid, including the spacing above the pager. */
	layoutFooter?: Ref<HTMLElement | null>
	/** Estimate row sizes independently of the currently loaded results. */
	useItemEstimate?: boolean
	/** Space kept for the pager below the list, in CSS pixels. */
	bottomReserve?: MaybeRefOrGetter<number>
	/** Keep page capacity stable when the on-screen keyboard opens. */
	useLayoutViewport?: boolean
	/** Expected row height used before real list data exists. */
	estimatedItemHeight?: MaybeRefOrGetter<number>
	/** Manga title display preference, resolved against the available grid height. */
	mangaTitlePreference?: Ref<MobileMangaTitleLines>
	/** Use the estimate until there is a rendered card to measure. */
	preferMeasuredRowHeight?: boolean
	maxPageSize?: number
	onMeasure?: (measurement: AutoPageSizeMeasurement) => void
}

export type AutoPageSizeMeasurement =
	| { mode: 'fixed'; pageSize: number }
	| {
		mode: 'auto'
		viewportHeight: number
		layoutTop: number
		layoutBottom: number
		layoutHeight: number
		listWidth: number
		cardWidth: number
		columns: number
		rowGap: number
		estimatedRowHeight: number
		measuredRowHeight: number
		rowHeight: number
		navHeight: number
		pagerReserve: number
		usableHeight: number
		rows: number
		calculatedPageSize: number
		pageSize: number
		maxPageSize: number
	}

function finitePixel(value: string) {
	const number = Number.parseFloat(value)
	return Number.isFinite(number) ? number : 0
}

function currentKind(kind: MaybeRefOrGetter<PageSizeKind> | undefined): PageSizeKind {
	return kind ? toValue(kind) : 'chapter'
}

function fixedPageSize(kind: PageSizeKind) {
	return Number(kind === 'manga'
		? preferencesStore.mangaPageSize
		: preferencesStore.chapterPageSize)
}

function findScrollPort(element: HTMLElement): HTMLElement | null {
	let parent = element.parentElement
	while (parent) {
		const overflowY = getComputedStyle(parent).overflowY
		if (overflowY === 'auto' || overflowY === 'scroll') return parent
		parent = parent.parentElement
	}
	return null
}

function firstRowColumnCount(rects: DOMRect[]) {
	if (!rects.length) return 1
	const firstTop = rects[0].top
	return Math.max(1, rects.filter(rect => Math.abs(rect.top - firstTop) < 2).length)
}

function cssLengthToPixels(value: string, element: HTMLElement) {
	const match = value.trim().match(/^([\d.]+)(px|rem|em)$/)
	if (!match) return 0
	const amount = Number(match[1])
	if (!Number.isFinite(amount)) return 0
	if (match[2] === 'px') return amount
	if (match[2] === 'rem') {
		return amount * finitePixel(getComputedStyle(document.documentElement).fontSize)
	}
	return amount * finitePixel(getComputedStyle(element).fontSize)
}

function countResolvedGridTracks(template: string) {
	if (!template || template === 'none' || template.includes('repeat(')) return 0
	let depth = 0
	let count = 0
	let inTrack = false
	for (const char of template.trim()) {
		if (char === '(') depth += 1
		if (char === ')') depth = Math.max(0, depth - 1)
		if (/\s/.test(char) && depth === 0) {
			if (inTrack) count += 1
			inTrack = false
		} else {
			inTrack = true
		}
	}
	return count + (inTrack ? 1 : 0)
}

function gridColumnCount(
	element: HTMLElement,
	style: CSSStyleDeclaration,
	columnGap: number,
	rects: DOMRect[],
) {
	if (style.display !== 'grid') return 1

	const template = style.gridTemplateColumns
	const fixedRepeat = template.match(/repeat\(\s*(\d+)\s*,/)
	if (fixedRepeat) return Math.max(1, Number(fixedRepeat[1]))

	const autoRepeat = template.match(
		/repeat\(\s*auto-(?:fill|fit)\s*,\s*minmax\(\s*([\d.]+(?:px|rem|em))/,
	)
	if (autoRepeat) {
		const minimumWidth = cssLengthToPixels(autoRepeat[1], element)
		if (minimumWidth > 0) {
			return Math.max(
				1,
				Math.floor((element.clientWidth + columnGap) / (minimumWidth + columnGap)),
			)
		}
	}

	const resolvedTracks = countResolvedGridTracks(template)
	if (resolvedTracks > 0) return resolvedTracks
	if (rects.length) return firstRowColumnCount(rects)
	return 1
}

/**
 * Calculates a page size from the rendered list rather than viewport
 * breakpoints. A value of 0 means that there is not enough rendered
 * information yet, or that the user selected a fixed page size.
 */
export function useAutoPageSize(
	container: Ref<HTMLElement | null>,
	options: AutoPageSizeOptions = {},
) {
	const autoPageSize = ref(0)
	const measurementReady = ref(false)
	const automaticTitleLines = ref<1 | 2>(1)
	let resizeObserver: ResizeObserver | null = null
	let mutationObserver: MutationObserver | null = null
	let observedScrollPort: HTMLElement | null = null
	let timer = 0
	let largestEstimatedHeight = 0
	let largestMeasuredHeight = 0
	let measuredWidth = 0

	function disconnectObservers() {
		resizeObserver?.disconnect()
		mutationObserver?.disconnect()
		resizeObserver = null
		mutationObserver = null
		observedScrollPort = null
	}

	function measure() {
		const kind = currentKind(options.kind)
		const preferredPageSize = fixedPageSize(kind)
		if (preferredPageSize > 0) {
			automaticTitleLines.value = 2
			autoPageSize.value = 0
			measurementReady.value = true
			options.onMeasure?.({ mode: 'fixed', pageSize: preferredPageSize })
			return
		}

		const element = container.value
		if (!element?.isConnected || element.clientWidth <= 0) {
			measurementReady.value = false
			return
		}

		const children = options.useItemEstimate ? [] : Array.from(element.children).filter(
			(child): child is HTMLElement =>
				child instanceof HTMLElement && getComputedStyle(child).display !== 'none',
		)
		const elementStyle = getComputedStyle(element)
		const rects = children.map(child => child.getBoundingClientRect())
		const rowGap = finitePixel(elementStyle.rowGap)
		const columnGap = finitePixel(elementStyle.columnGap)
		const elementWidth = element.clientWidth

		// Card height changes with its width. Do not retain a measurement from a
		// previous column layout after the container width changes.
		if (Math.abs(elementWidth - measuredWidth) > 1) {
			largestEstimatedHeight = 0
			largestMeasuredHeight = 0
			measuredWidth = elementWidth
		}

		const columns = gridColumnCount(element, elementStyle, columnGap, rects)
		const estimatedWidth = Math.max(
			1,
			(elementWidth - Math.max(0, columns - 1) * columnGap) / columns,
		)
		const renderedHeight = rects.length
			? Math.max(...rects.map(rect => rect.height), 1)
			: 0
		const renderedWidth = rects.length
			? Math.max(1, Math.min(...rects.map(rect => rect.width)))
			: estimatedWidth
		const rootFontSize = finitePixel(getComputedStyle(document.documentElement).fontSize) || 10
		const configuredItemHeight = Number(toValue(options.estimatedItemHeight))
		const fallbackItemHeight = Number.isFinite(configuredItemHeight) && configuredItemHeight > 0
			? configuredItemHeight
			: options.useItemEstimate ? 9.6 * rootFontSize : 96
		const scrollPort = findScrollPort(element)
		const viewportBottom = options.useLayoutViewport
			? window.innerHeight
			: window.visualViewport?.height || window.innerHeight
		const header = options.layoutHeader?.value
		const contentTop = header?.getBoundingClientRect().bottom ?? element.getBoundingClientRect().top
		const scrollOffset = header ? scrollPort?.scrollTop ?? window.scrollY : 0
		const scrollPortRect = scrollPort?.getBoundingClientRect()
		const layoutTop = Math.max(contentTop + scrollOffset, scrollPortRect?.top || 0)
		const layoutBottom = Math.min(viewportBottom, scrollPortRect?.bottom || viewportBottom)
		const layoutHeight = Math.max(0, layoutBottom - layoutTop)
		const footer = options.layoutFooter?.value
		const bottomPadding = footer && scrollPort ? finitePixel(getComputedStyle(scrollPort).paddingBottom) : 0
		const configuredReserve = Number(toValue(options.bottomReserve))
		const fallbackReserve = Number.isFinite(configuredReserve) && configuredReserve >= 0
			? configuredReserve : rootFontSize * 10
		const pagerReserve = footer?.getBoundingClientRect().height ?? fallbackReserve
		const navHeight = visibleMobileNavHeight(footer ? layoutBottom : undefined)
		const usableHeight = Math.max(0, layoutHeight - pagerReserve - Math.max(navHeight, bottomPadding))

		let titleLines = options.mangaTitlePreference?.value
		const cardRemSize = titleLines === undefined ? rootFontSize : mangaCardRemSize(element, rootFontSize)
		if (titleLines === 'auto') {
			const fittedLines = fitMangaTitleLines(renderedWidth, cardRemSize, usableHeight, rowGap)
			if (fittedLines !== automaticTitleLines.value) {
				automaticTitleLines.value = fittedLines
				largestEstimatedHeight = 0
				largestMeasuredHeight = 0
				// Measure the cards after Vue applies the new line limit.
				scheduleMeasure(0)
				return
			}
			titleLines = fittedLines
		}

		const mangaRowHeight = titleLines === undefined
			? renderedWidth * 4 / 3 + 82
			: estimateMangaRowHeight(renderedWidth, cardRemSize, titleLines)
		const estimatedRowHeight = kind === 'manga' ? mangaRowHeight : fallbackItemHeight
		largestEstimatedHeight = Math.max(largestEstimatedHeight, estimatedRowHeight)
		largestMeasuredHeight = Math.max(largestMeasuredHeight, renderedHeight)
		// Keep the largest real row at this width across loads so a short or empty page
		// cannot shrink the row height and trigger alternating page sizes.
		const rowHeight = options.preferMeasuredRowHeight && largestMeasuredHeight > 0
			? largestMeasuredHeight
			: Math.max(largestEstimatedHeight, largestMeasuredHeight)
		const rows = countFittingRows(usableHeight, rowHeight, rowGap)
		const maxPageSize = Math.max(columns, options.maxPageSize || (kind === 'manga' ? 120 : 200))
		const calculatedPageSize = Math.min(maxPageSize, columns * rows)

		// 容器高度会随“本页实际渲染条数”变化。容量在 N / N-1 之间来回抖动时
		// 会触发无限重载（收藏页章节 Tab 实测为 3/4 循环）；相差 1 不改变可见
		// 行数，保持原容量即可。
		const keepPreviousSize = !footer && !options.useItemEstimate && autoPageSize.value > 0
			&& Math.abs(calculatedPageSize - autoPageSize.value) <= 1
		if (!keepPreviousSize) autoPageSize.value = calculatedPageSize
		measurementReady.value = true
		options.onMeasure?.({
			mode: 'auto', viewportHeight: viewportBottom, layoutTop, layoutBottom, layoutHeight,
			listWidth: elementWidth, cardWidth: renderedWidth, columns, rowGap, estimatedRowHeight,
			measuredRowHeight: largestMeasuredHeight, rowHeight, navHeight, pagerReserve, usableHeight,
			rows, calculatedPageSize, pageSize: autoPageSize.value, maxPageSize,
		})
	}

	function scheduleMeasure(delay = 80) {
		window.clearTimeout(timer)
		timer = window.setTimeout(measure, delay)
	}

	function connectObservers() {
		disconnectObservers()
		const element = container.value
		if (!element) return

		observedScrollPort = findScrollPort(element)
		if (typeof ResizeObserver !== 'undefined') {
			resizeObserver = new ResizeObserver(() => scheduleMeasure(120))
			resizeObserver.observe(element)
			const header = options.layoutHeader?.value
			if (header) resizeObserver.observe(header)
			const footer = options.layoutFooter?.value
			if (footer) resizeObserver.observe(footer)
			if (observedScrollPort && observedScrollPort !== element) {
				resizeObserver.observe(observedScrollPort)
			}
		}

		if (!options.useItemEstimate && typeof MutationObserver !== 'undefined') {
			mutationObserver = new MutationObserver(() => scheduleMeasure(0))
			mutationObserver.observe(element, { childList: true, subtree: true })
		}
		scheduleMeasure(0)
	}

	function handleViewportResize() {
		scheduleMeasure(120)
	}

	watch([container, () => options.layoutHeader?.value, () => options.layoutFooter?.value], () => nextTick(connectObservers), { flush: 'post' })
	watch(
		() => [
			currentKind(options.kind),
			preferencesStore.mangaPageSize,
			preferencesStore.chapterPageSize,
			Number(toValue(options.bottomReserve)),
			Number(toValue(options.estimatedItemHeight)),
			options.mangaTitlePreference?.value,
		],
		() => {
			largestEstimatedHeight = 0
			largestMeasuredHeight = 0
			measurementReady.value = false
			scheduleMeasure(0)
		},
	)

	onMounted(() => {
		void nextTick(connectObservers)
		window.addEventListener('resize', handleViewportResize)
		window.visualViewport?.addEventListener('resize', handleViewportResize)
		void document.fonts?.ready.then(() => scheduleMeasure(0))
	})

	onBeforeUnmount(() => {
		window.clearTimeout(timer)
		disconnectObservers()
		window.removeEventListener('resize', handleViewportResize)
		window.visualViewport?.removeEventListener('resize', handleViewportResize)
	})

	return {
		autoPageSize,
		measurementReady,
		automaticTitleLines,
		recalculate: () => {
			measurementReady.value = false
			scheduleMeasure(0)
		},
	}
}
