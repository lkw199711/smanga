import { computed, ref } from 'vue';
import serveSettingApi from '@/api/serve-setting';
import { userConfig } from '@/store';

export const readerImageProfiles = ['original', 'high', 'balanced', 'compact'] as const;
export type ReaderImageProfile = (typeof readerImageProfiles)[number];
export type ReaderImagePreference = ReaderImageProfile | 'default';

export function isReaderImageProfile(value: unknown): value is ReaderImageProfile {
	return readerImageProfiles.some(profile => profile === value);
}

export function readerImagePreference(value: unknown): ReaderImagePreference {
	return isReaderImageProfile(value) ? value : 'default';
}

export const readerImageQualityOverride = ref<ReaderImageProfile>();
export const readerCompressionAvailable = ref<boolean>();
export const readerServerDefaultProfile = ref<ReaderImageProfile>();

export const readerImageProfile = computed<ReaderImageProfile>(() => {
	if (readerCompressionAvailable.value === false) return 'original';
	const preference = userConfig.readImageQuality;
	return readerImageQualityOverride.value
		?? (isReaderImageProfile(preference) ? preference : readerServerDefaultProfile.value)
		?? 'original';
});

let capabilityRequest: Promise<void> | undefined;

export function applyReaderCompressionConfig(config?: { enabled?: unknown; defaultProfile?: unknown }) {
	readerCompressionAvailable.value = config?.enabled === 1 || config?.enabled === true;
	const profile = config?.defaultProfile;
	readerServerDefaultProfile.value = isReaderImageProfile(profile) ? profile : undefined;
}

export function refreshReaderCompressionAvailability(force = false) {
	if (capabilityRequest && !force) return capabilityRequest;
	const request: Promise<void> = serveSettingApi.get().then((settings) => {
		if (capabilityRequest !== request) return;
		applyReaderCompressionConfig(settings?.imageCompress);
	}).catch(() => {
		// Keep the last known capability during transient connection failures.
	}).finally(() => {
		if (capabilityRequest === request) capabilityRequest = undefined;
	});
	capabilityRequest = request;
	return request;
}
