<template>
	<div class="reader-quality-select">
		<span v-if="!hideLabel">{{ $t(labelKey) }}</span>
		<select :aria-label="$t(labelKey)" :value="draftProfile" :disabled="!preference && unavailable" @change="changeProfile">
			<option v-if="preference" value="default">{{ $t('option.followServerImageQuality') }}</option>
			<option v-for="quality in readerImageProfiles" :key="quality" :value="quality">
				{{ $t(`option.imageQualityProfiles.${quality}`) }}
			</option>
		</select>
		<small v-if="unavailable">{{ $t('option.imageQualityUnavailable') }}</small>
		<ReaderQualityHint
			:profile="draftProfile === 'default' ? followedProfile : draftProfile"
			:follow-server="draftProfile === 'default'"
			:server-width="readerServerCustomWidth"
			:server-quality="readerServerCustomQuality"
		/>
		<div v-if="draftProfile === 'custom'" class="reader-custom">
			<CompressionSizeFields v-model:width="width" v-model:quality="quality" />
			<button type="button" :disabled="!valid || (!preference && unavailable)" @click="applyCustom">
				{{ $t('option.compression.apply') }}
			</button>
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import CompressionSizeFields from '@/components/compression-size-fields.vue';
import ReaderQualityHint from '@/components/reader-quality-hint.vue';
import { inIntegerRange } from '@/utils/compression-estimate';
import { userConfig } from '@/store';
import {
	readerCompressionAvailable,
	isReaderImageProfile,
	readerImageRequestOptions,
	readerImagePreference,
	readerImageProfiles,
	readerImageQualityOverride,
	readerServerDefaultProfile,
	readerServerCustomWidth,
	readerServerCustomQuality,
	refreshReaderCompressionAvailability,
} from '@/utils/reader-image-quality';

const props = defineProps<{ preference?: boolean; hideLabel?: boolean }>();
const emit = defineEmits<{ change: [] }>();
const labelKey = computed(() => props.preference ? 'option.defaultImageQuality' : 'option.imageQuality');
const unavailable = computed(() => readerCompressionAvailable.value === false);
const followedProfile = computed(() => unavailable.value ? 'original' : readerServerDefaultProfile.value);
const profile = computed(() => props.preference
	? readerImagePreference(userConfig.readImageQuality)
	: readerImageRequestOptions.value.profile);
const draftProfile = ref(profile.value);
const width = ref(userConfig.readImageCustomWidth);
const quality = ref(userConfig.readImageCustomQuality);
const valid = computed(() => inIntegerRange(width.value, 400, 3200) && inIntegerRange(quality.value, 40, 95));

function syncCustom() {
	const effective = props.preference ? undefined : readerImageRequestOptions.value;
	width.value = effective?.width ?? userConfig.readImageCustomWidth;
	quality.value = effective?.quality ?? userConfig.readImageCustomQuality;
}

watch(profile, value => {
	draftProfile.value = value;
	syncCustom();
});
watch([() => userConfig.readImageCustomWidth, () => userConfig.readImageCustomQuality, readerImageRequestOptions], syncCustom, { immediate: true });

function changeProfile(event: Event) {
	const next = (event.target as HTMLSelectElement).value;
	draftProfile.value = readerImagePreference(next);
	if (next === 'custom') {
		syncCustom();
		return;
	}
	if (props.preference) userConfig.readImageQuality = readerImagePreference(next);
	else if (isReaderImageProfile(next)) readerImageQualityOverride.value = { profile: next };
	else return;
	emit('change');
}

function applyCustom() {
	if (!valid.value) return;
	if (props.preference) {
		userConfig.readImageCustomWidth = Number(width.value);
		userConfig.readImageCustomQuality = Number(quality.value);
		userConfig.readImageQuality = 'custom';
	} else {
		readerImageQualityOverride.value = { profile: 'custom', width: Number(width.value), quality: Number(quality.value) };
	}
	emit('change');
}

onMounted(() => { void refreshReaderCompressionAvailability(); });
</script>

<style scoped>
.reader-quality-select {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-wrap: wrap;
	gap: 0.4rem 0.8rem;
	color: var(--setting-label, currentColor);
}

.reader-quality-select select {
	font: inherit;
	font-size: var(--reader-quality-font-size, inherit);
	color: var(--setting-control-text, var(--el-text-color-primary, #25262b));
	background: var(--setting-control-background, var(--el-fill-color-blank, #fff));
	border: 1px solid var(--setting-card-border, var(--el-border-color, #aaa));
	border-radius: var(--setting-control-radius, 0.35rem);
	padding: 0.25rem 0.45rem;
	max-width: 100%;
}

.reader-quality-select small, .reader-custom { flex-basis: 100%; }
.reader-custom { display: grid; gap: 0.5rem; min-width: 0; }
.reader-custom button { justify-self: start; font: inherit; }
</style>
