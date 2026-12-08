import { readerCustomQuality, readerCustomWidth } from './compression-estimate';
import { applyCoverCompressionConfig } from './cover-compression';
import { computed, ref } from 'vue';
import serveSettingApi from '@/api/serve-setting';
import { userConfig } from '@/store';

export const readerImageProfiles = ['original', 'high', 'balanced', 'compact', 'custom'] as const;
export type ReaderImageProfile = (typeof readerImageProfiles)[number];
export type ReaderImagePreference = ReaderImageProfile | 'default';

export function isReaderImageProfile(value: unknown): value is ReaderImageProfile {
	return readerImageProfiles.some(profile => profile === value);
}

export function readerImagePreference(value: unknown): ReaderImagePreference {
	return isReaderImageProfile(value) ? value : 'default';
}

export type ReaderImageOptions = { profile: ReaderImageProfile; width?: number; quality?: number };

export const readerImageQualityOverride = ref<ReaderImageOptions>();
export const readerCompressionAvailable = ref<boolean>();
export const readerServerDefaultProfile = ref<ReaderImageProfile>();

export const readerServerCustomWidth = ref(1200);
export const readerServerCustomQuality = ref(75);

export const readerImageRequestOptions = computed<ReaderImageOptions>((previous) => {
	const override = readerImageQualityOverride.value;
	const preference = userConfig.readImageQuality;
	const profile = readerCompressionAvailable.value === false
		? 'original'
		: override?.profile ?? (isReaderImageProfile(preference) ? preference : readerServerDefaultProfile.value) ?? 'original';
	const followingServer = preference === 'default';
	const width = profile === 'custom'
		? readerCustomWidth(override?.width ?? (followingServer ? readerServerCustomWidth.value : userConfig.readImageCustomWidth))
		: undefined;
	const quality = profile === 'custom'
		? readerCustomQuality(override?.quality ?? (followingServer ? readerServerCustomQuality.value : userConfig.readImageCustomQuality))
		: undefined;
	if (previous?.profile === profile && previous.width === width && previous.quality === quality) return previous;
	return { profile, width, quality };
});

export const readerImageProfile = computed(() => readerImageRequestOptions.value.profile);



let capabilityRequest: Promise<void> | undefined;
let lastConfigLoad = 0;

export function applyReaderCompressionConfig(config?: { enabled?: unknown; defaultProfile?: unknown; customWidth?: unknown; customQuality?: unknown }) {
	readerCompressionAvailable.value = config?.enabled === 1 || config?.enabled === true;
	const profile = config?.defaultProfile;
	readerServerDefaultProfile.value = isReaderImageProfile(profile) ? profile : undefined;
	readerServerCustomWidth.value = readerCustomWidth(config?.customWidth);
	readerServerCustomQuality.value = readerCustomQuality(config?.customQuality);
}

export function refreshReaderCompressionAvailability(force = false) {
	if (capabilityRequest && !force) return capabilityRequest;
	if (!force && Date.now() - lastConfigLoad < 15_000) return Promise.resolve();
	const request: Promise<void> = serveSettingApi.get().then((settings) => {
		if (capabilityRequest !== request) return;
		applyReaderCompressionConfig(settings?.imageCompress);
		applyCoverCompressionConfig(settings?.coverCompress);
		lastConfigLoad = Date.now();
	}).catch(() => {
		// Keep the last known capability during transient connection failures.
	}).finally(() => {
		if (capabilityRequest === request) capabilityRequest = undefined;
	});
	capabilityRequest = request;
	return request;
}
