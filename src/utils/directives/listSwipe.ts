import type { ObjectDirective } from 'vue'
import { userConfig } from '@/store'

interface ListSwipeOptions {
	page: number
	pageSize: number
	total: number
	disabled?: boolean
	pageChange: (page: number, pageSize: number) => void | Promise<unknown>
}

interface Gesture {
	id: number
	x: number
	y: number
	page: number
	pageSize: number
	axis?: 'horizontal' | 'vertical'
}

const interactive = [
	'input', 'textarea', 'select', 'button', 'a', 'label', 'summary',
	'[role="button"]', '[role="link"]', '[contenteditable]:not([contenteditable="false"])',
	'.media-pager', '.batch-toolbar', '.batch-toolbar-fixed',
].join(',')

const states = new WeakMap<HTMLElement, { options: ListSwipeOptions; listeners: AbortController }>()

function canStartOn(target: EventTarget | null, surface: HTMLElement) {
	for (let element = target instanceof Element ? target : null; element; element = element.parentElement) {
		if (element.matches(interactive)) return false
		if (element.scrollWidth > element.clientWidth && /^(auto|scroll|overlay)$/.test(getComputedStyle(element).overflowX)) {
			return false
		}
		if (element === surface) return true
	}
	return false
}

function lockAxis(gesture: Gesture, x: number, y: number) {
	if (gesture.axis || Math.max(x, y) < 10) return
	if (y > x * 1.25) gesture.axis = 'vertical'
	else if (x > y * 1.25) gesture.axis = 'horizontal'
}

const listSwipe: ObjectDirective<HTMLElement, ListSwipeOptions> = {
	mounted(surface, { value }) {
		const listeners = new AbortController()
		const state = { options: value, listeners }
		states.set(surface, state)

		let gesture: Gesture | undefined
		let pageChangePending = false
		let suppressClickUntil = 0
		const doc = surface.ownerDocument
		const isDisabled = () => state.options.disabled || pageChangePending ||
			doc.body.classList.contains('batch-marquee-active')

		const passive = { passive: true, signal: listeners.signal }
		const cancelable = { passive: false, signal: listeners.signal }

		// A second finger can land outside this surface while the first remains on it.
		doc.addEventListener('touchstart', (event) => {
			if (event.touches.length > 1) gesture = undefined
		}, { ...passive, capture: true })

		surface.addEventListener('touchstart', (event) => {
			suppressClickUntil = 0
			gesture = undefined
			if (event.touches.length !== 1 || isDisabled() || event.defaultPrevented || !canStartOn(event.target, surface)) return
			const touch = event.touches[0]
			const { page, pageSize } = state.options
			gesture = { id: touch.identifier, x: touch.clientX, y: touch.clientY, page, pageSize }
		}, passive)

		surface.addEventListener('touchmove', (event) => {
			if (!gesture || isDisabled()) return
			const touch = event.touches[0]
			if (event.touches.length !== 1 || touch.identifier !== gesture.id) {
				gesture = undefined
				return
			}
			lockAxis(gesture, Math.abs(touch.clientX - gesture.x), Math.abs(touch.clientY - gesture.y))
			if (gesture.axis === 'horizontal' && event.cancelable) event.preventDefault()
		}, cancelable)

		surface.addEventListener('touchend', async (event) => {
			const started = gesture
			gesture = undefined
			if (!started || event.touches.length || isDisabled()) return
			const touch = Array.from(event.changedTouches).find(item => item.identifier === started.id)
			if (!touch) return
			const dx = touch.clientX - started.x
			const distance = Math.abs(dx)
			const verticalDistance = Math.abs(touch.clientY - started.y)
			lockAxis(started, distance, verticalDistance)
			if (started.axis !== 'horizontal') return

			suppressClickUntil = performance.now() + 400
			if (event.cancelable) event.preventDefault()
			if (distance < 56 || distance <= verticalDistance * 1.4) return

			const { page, pageSize, total, pageChange } = state.options
			if (page !== started.page || pageSize !== started.pageSize || !Number.isFinite(pageSize) || pageSize <= 0) return
			const totalPages = Math.max(1, Math.ceil(total / pageSize))
			const direction = dx < 0 ? 1 : -1
			const nextPage = page + (userConfig.pageTurningReverse ? -direction : direction)
			if (!Number.isInteger(nextPage) || !Number.isFinite(totalPages) || nextPage < 1 || nextPage > totalPages) return

			pageChangePending = true
			try {
				await pageChange(nextPage, pageSize)
			} catch (error) {
				console.error('Failed to change list page after swipe', error)
			} finally {
				pageChangePending = false
			}
		}, cancelable)

		surface.addEventListener('touchcancel', () => { gesture = undefined }, passive)
		surface.addEventListener('pointerdown', (event) => {
			if (event.pointerType !== 'touch') suppressClickUntil = 0
		}, passive)
		surface.addEventListener('click', (event) => {
			if (event.detail === 0 || performance.now() >= suppressClickUntil) return
			suppressClickUntil = 0
			event.preventDefault()
			event.stopImmediatePropagation()
		}, { capture: true, signal: listeners.signal })
	},
	updated(surface, { value }) {
		const state = states.get(surface)
		if (state) state.options = value
	},
	beforeUnmount(surface) {
		states.get(surface)?.listeners.abort()
		states.delete(surface)
	},
}

export default listSwipe
