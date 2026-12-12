<template>
	<div class="reader-quality-hint">
		<p v-if="followServer && profile">
			{{ $t('option.compression.readerFollowsServer', { profile: $t(`option.imageQualityProfiles.${profile}`) }) }}
		</p>
		<p v-else-if="followServer">{{ $t('option.compression.readerServerUnknown') }}</p>
		<p v-if="profile === 'original'">{{ $t('option.compression.readerOriginal') }}</p>
		<div v-else-if="profile === 'custom' && !followServer" class="reader-preset-reference">
			<p>{{ $t('option.compression.readerPresetReference') }}</p>
			<ul>
				<li v-for="(params, name) in readerPresets" :key="name">
					{{ $t(`option.imageQualityProfiles.${name}`) }} · {{ $t('option.compression.readerSpec', params) }}
				</li>
			</ul>
		</div>
		<CompressionSizeFields v-else-if="spec" readonly :width="spec.width" :quality="spec.quality" />
	</div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import CompressionSizeFields from '@/components/compression-size-fields.vue'
import { readerPresets } from '@/utils/compression-estimate'
import type { ReaderImageProfile } from '@/utils/reader-image-quality'

const props = defineProps<{
	profile?: ReaderImageProfile
	followServer?: boolean
	serverWidth?: number
	serverQuality?: number
}>()

const spec = computed(() => {
	const profile = props.profile
	if (!profile || profile === 'original') return undefined
	if (profile === 'custom') {
		if (props.serverWidth !== undefined && props.serverQuality !== undefined) {
			return { width: props.serverWidth, quality: props.serverQuality }
		}
		return undefined
	}
	return readerPresets[profile]
})
</script>

<style scoped>
.reader-quality-hint {
	flex-basis: 100%;
	min-width: 0;
	font-size: var(--reader-quality-font-size, 0.9em);
	line-height: 1.45;
	color: var(--setting-label, inherit);
	overflow-wrap: anywhere;
}
.reader-quality-hint p { margin: 0; }
.reader-preset-reference ul { margin: 0.25rem 0 0; padding-inline-start: 1.4em; }
</style>
