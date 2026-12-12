<template>
	<fieldset class="reader-compression-settings" :disabled="busy || readerCompressionAvailable === undefined">
		<label>
			<span>{{ $t('option.imageCompressionEnabled') }}</span>
			<input v-model="enabled" type="checkbox" @change="save('enabled')" />
		</label>
		<label>
			<span>{{ $t('option.serverDefaultImageQuality') }}</span>
			<select v-model="profile" @change="changeProfile">
				<option v-for="quality in readerImageProfiles" :key="quality" :value="quality">
					{{ $t(`option.imageQualityProfiles.${quality}`) }}
				</option>
			</select>
		</label>
		<ReaderQualityHint :profile="profile" />
		<div v-if="profile === 'custom'" class="reader-custom">
			<CompressionSizeFields v-model:width="width" v-model:quality="quality" />
			<button type="button" :disabled="!valid" @click="save('custom')">{{ $t('option.compression.apply') }}</button>
		</div>
	</fieldset>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { useI18n } from 'vue-i18n';
import serveSettingApi from '@/api/serve-setting';
import CompressionSizeFields from '@/components/compression-size-fields.vue';
import ReaderQualityHint from '@/components/reader-quality-hint.vue';
import { inIntegerRange } from '@/utils/compression-estimate';
import {
	applyReaderCompressionConfig,
	readerCompressionAvailable,
	readerImageProfiles,
	readerServerDefaultProfile,
	readerServerCustomWidth,
	readerServerCustomQuality,
	refreshReaderCompressionAvailability,
	type ReaderImageProfile,
} from '@/utils/reader-image-quality';

const { t } = useI18n();
const busy = ref(true);
const enabled = ref(false);
const profile = ref<ReaderImageProfile>('original');
const width = ref(1200);
const quality = ref(75);
const valid = computed(() => inIntegerRange(width.value, 400, 3200) && inIntegerRange(quality.value, 40, 95));

function syncForm() {
	enabled.value = readerCompressionAvailable.value === true;
	profile.value = readerServerDefaultProfile.value ?? 'original';
	width.value = readerServerCustomWidth.value;
	quality.value = readerServerCustomQuality.value;
}

watch([readerCompressionAvailable, readerServerDefaultProfile, readerServerCustomWidth, readerServerCustomQuality], syncForm, { immediate: true });

function changeProfile() {
	if (profile.value !== 'custom') void save('defaultProfile');
}

async function save(field: 'enabled' | 'defaultProfile' | 'custom') {
	if (field === 'custom' && !valid.value) return;
	busy.value = true;
	try {
		const value = field === 'enabled' ? Number(enabled.value) : profile.value;
		const config = field === 'custom'
			? await serveSettingApi.setSection('imageCompress', { defaultProfile: 'custom', customWidth: Number(width.value), customQuality: Number(quality.value) })
			: await serveSettingApi.set('imageCompress', field, value);
		if (config?.imageCompress) applyReaderCompressionConfig(config.imageCompress);
		await refreshReaderCompressionAvailability(true);
	} catch {
		ElMessage.error(t('option.imageCompressionSaveFailed'));
	} finally {
		syncForm();
		busy.value = false;
	}
}

onMounted(async () => {
	await refreshReaderCompressionAvailability();
	busy.value = false;
});
</script>

<style scoped>
.reader-compression-settings {
	display: grid;
	gap: 1rem;
	margin: 0;
	padding: 0;
	border: 0;
}

.reader-compression-settings label {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 0.8rem;
}

.reader-compression-settings select {
	font: inherit;
	color: var(--el-text-color-primary);
	background: var(--el-fill-color-blank);
	border: 1px solid var(--el-border-color);
	border-radius: 0.6rem;
	padding: 0.6rem 0.8rem;
}
.reader-custom { display: grid; gap: 0.5rem; }
.reader-custom button { justify-self: start; font: inherit; }
</style>
