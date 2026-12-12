import { computed, shallowRef } from 'vue'
import { coverPresets } from './compression-estimate'

export const coverProfiles = ['original', 'high', 'balanced', 'compact', 'custom'] as const
export type CoverProfile = typeof coverProfiles[number]
export interface CoverCompressionConfig {
	enabled: number
	profile: CoverProfile
	maxWidth: number
	maxHeight: number
	quality: number
	cacheEnabled?: number
	cacheMaxMB?: number
	cacheEpoch: number
}

export const coverCompression = shallowRef<CoverCompressionConfig>()

export function applyCoverCompressionConfig(config?: CoverCompressionConfig) {
	coverCompression.value = config
}

export const coverCompressionSignature = computed(() => {
	const config = coverCompression.value
	if (!config) return ''
	const profile = config.enabled ? config.profile : 'original'
	const spec = profile === 'custom'
		? [config.maxWidth, config.maxHeight, config.quality]
		: profile === 'original' ? null : Object.values(coverPresets[profile])
	return JSON.stringify([profile, spec, config.cacheEpoch])
})
