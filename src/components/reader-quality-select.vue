<template>
	<label class="reader-quality-select">
		<span v-if="!hideLabel">{{ $t(labelKey) }}</span>
		<select :aria-label="$t(labelKey)" :value="profile" :disabled="!preference && unavailable" @change="changeProfile">
			<option v-if="preference" value="default">{{ $t('option.followServerImageQuality') }}</option>
			<option v-for="quality in readerImageProfiles" :key="quality" :value="quality">
				{{ $t(`option.imageQualityProfiles.${quality}`) }}
			</option>
		</select>
		<small v-if="unavailable">{{ $t('option.imageQualityUnavailable') }}</small>
	</label>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { userConfig } from '@/store';
import {
	readerCompressionAvailable,
	isReaderImageProfile,
	readerImageProfile,
	readerImagePreference,
	readerImageProfiles,
	readerImageQualityOverride,
	refreshReaderCompressionAvailability,
} from '@/utils/reader-image-quality';

const props = defineProps<{ preference?: boolean; hideLabel?: boolean }>();
const emit = defineEmits<{ change: [] }>();
const labelKey = computed(() => props.preference ? 'option.defaultImageQuality' : 'option.imageQuality');
const unavailable = computed(() => readerCompressionAvailable.value === false);
const profile = computed(() => props.preference ? readerImagePreference(userConfig.readImageQuality) : readerImageProfile.value);

function changeProfile(event: Event) {
	const next = (event.target as HTMLSelectElement).value;
	if (props.preference) userConfig.readImageQuality = readerImagePreference(next);
	else if (isReaderImageProfile(next)) readerImageQualityOverride.value = next;
	else return;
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
}

.reader-quality-select small { flex-basis: 100%; }
</style>
