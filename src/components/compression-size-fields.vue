<template>
	<div class="compression-size-fields">
		<div v-if="!readonly" class="compression-size-inputs">
			<label>{{ $t('option.compression.width') }}
				<input v-model.number="width" type="number" required step="1" :min="cover ? 160 : 400" :max="cover ? 1600 : 3200" />
			</label>
			<label v-if="cover">{{ $t('option.compression.height') }}
				<input v-model.number="height" type="number" required step="1" min="200" max="2400" />
			</label>
			<label>{{ $t('option.compression.quality') }}
				<input v-model.number="quality" type="number" required step="1" min="40" max="95" />
			</label>
		</div>
		<p v-else-if="cover">{{ width }} × {{ height }} px · WebP {{ quality }}</p>
		<p v-else>{{ $t('option.compression.readerSpec', { width, quality }) }}</p>
		<template v-if="estimate">
			<p>{{ $t(cover ? 'option.compression.coverEstimate' : 'option.compression.pageEstimate', estimate) }}</p>
			<p v-if="cover">{{ $t('option.compression.bulkEstimate', estimate) }}</p>
			<small>{{ $t('option.compression.estimateNote') }}</small>
		</template>
	</div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { estimateCompressionSize, inIntegerRange } from '@/utils/compression-estimate'

const props = defineProps<{ cover?: boolean; readonly?: boolean }>()
const width = defineModel<number>('width', { required: true })
const height = defineModel<number>('height')
const quality = defineModel<number>('quality', { required: true })
const estimate = computed(() => {
	if (!inIntegerRange(width.value, props.cover ? 160 : 400, props.cover ? 1600 : 3200) ||
		!inIntegerRange(quality.value, 40, 95) ||
		(props.cover && !inIntegerRange(height.value, 200, 2400))) return null
	return estimateCompressionSize(width.value, quality.value, props.cover ? height.value : undefined)
})
</script>

<style scoped>
.compression-size-fields { display: grid; gap: 0.4rem; }
.compression-size-fields p { margin: 0; }
.compression-size-inputs { display: flex; flex-wrap: wrap; gap: 0.6rem 1rem; }
.compression-size-inputs label { display: grid; gap: 0.3rem; }
.compression-size-inputs input {
	width: 8rem;
	max-width: 100%;
	font: inherit;
	color: var(--setting-control-text, var(--el-text-color-primary));
	background: var(--setting-control-background, var(--el-fill-color-blank));
	border: 1px solid var(--setting-card-border, var(--el-border-color));
	border-radius: 0.4rem;
	padding: 0.3rem 0.5rem;
}
</style>
