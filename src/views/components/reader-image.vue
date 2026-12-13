<template>
	<img ref="imgEl" :src="src" :alt="altText" />
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import imageApi from '@/api/image'
import placeholder from '@/assets/s-blue-high.png'
import { readerImageRequestOptions } from '@/utils/reader-image-quality'
import { isAbortError } from '@/utils/request-scheduler'

const props = withDefaults(
	defineProps<{
		file?: string
		alt?: string
		lazy?: boolean
	}>(),
	{
		file: '',
		alt: '',
		lazy: true,
	}
)

const imgEl = ref<HTMLElement | null>(null)
const src = ref<string>(placeholder)
const visible = ref(!props.lazy)
let observer: IntersectionObserver | null = null

const altText = computed(() => props.alt || 'image')

onMounted(() => {
	if (!props.lazy || typeof IntersectionObserver === 'undefined') {
		visible.value = true
		return
	}
	if (!imgEl.value) return
	observer = new IntersectionObserver((entries) => {
		for (const e of entries) {
			if (!e.isIntersecting) continue
			visible.value = true
			observer?.disconnect()
			observer = null
			break
		}
	})
	observer.observe(imgEl.value)
})

onBeforeUnmount(() => {
	observer?.disconnect()
	observer = null
})

watch(
	[() => props.file, readerImageRequestOptions, visible],
	async ([file, options, canLoad], previous, onCleanup) => {
		if (!file || file !== previous?.[0]) src.value = placeholder
		if (!file || !canLoad) return
		const request = new AbortController()
		onCleanup(() => request.abort())
		try {
			const next = await imageApi.get({ file, ...options, signal: request.signal })
			if (!request.signal.aborted) src.value = next || placeholder
		} catch (error) {
			if (!isAbortError(error)) throw error
		}
	},
	{ immediate: true }
)
</script>
