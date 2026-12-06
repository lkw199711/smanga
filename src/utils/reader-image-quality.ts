import { computed, ref } from 'vue';
import serveSettingApi from '@/api/serve-setting';
import { userConfig } from '@/store';

export const readerImageProfiles = ['original', 'high', 'balanced', 'compact'] as const;
export type ReaderImageProfile = (typeof readerImageProfiles)[number];

export const readerImageQualityOverride = ref<ReaderImageProfile>();
export const readerCompressionAvailable = ref<boolean>();

export const readerImageProfile = computed<ReaderImageProfile>(() => {
	const profile = readerImageQualityOverride.value ?? userConfig.readImageQuality;
	return readerCompressionAvailable.value !== false && readerImageProfiles.includes(profile)
		? profile
		: 'original';
});

let capabilityRequest: Promise<void> | undefined;

export function refreshReaderCompressionAvailability() {
	capabilityRequest ??= serveSettingApi.get().then((settings) => {
		const enabled = settings?.imageCompress?.enabled;
		readerCompressionAvailable.value = enabled === 1 || enabled === true;
	}).catch(() => {
		// Keep the last known capability during transient connection failures.
	}).finally(() => { capabilityRequest = undefined; });
	return capabilityRequest;
}
