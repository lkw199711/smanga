<template>
	<fieldset class="reader-compression-settings" :disabled="busy || readerCompressionAvailable === undefined">
		<label>
			<span>{{ $t('option.imageCompressionEnabled') }}</span>
			<input v-model="enabled" type="checkbox" @change="save('enabled')" />
		</label>
		<label>
			<span>{{ $t('option.serverDefaultImageQuality') }}</span>
			<select v-model="profile" @change="save('defaultProfile')">
				<option v-for="quality in readerImageProfiles" :key="quality" :value="quality">
					{{ $t(`option.imageQualityProfiles.${quality}`) }}
				</option>
			</select>
		</label>
	</fieldset>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { useI18n } from 'vue-i18n';
import serveSettingApi from '@/api/serve-setting';
import {
	applyReaderCompressionConfig,
	readerCompressionAvailable,
	readerImageProfiles,
	readerServerDefaultProfile,
	refreshReaderCompressionAvailability,
	type ReaderImageProfile,
} from '@/utils/reader-image-quality';

const { t } = useI18n();
const busy = ref(true);
const enabled = ref(false);
const profile = ref<ReaderImageProfile>('original');

function syncForm() {
	enabled.value = readerCompressionAvailable.value === true;
	profile.value = readerServerDefaultProfile.value ?? 'original';
}

watch([readerCompressionAvailable, readerServerDefaultProfile], syncForm, { immediate: true });

async function save(field: 'enabled' | 'defaultProfile') {
	busy.value = true;
	try {
		const value = field === 'enabled' ? Number(enabled.value) : profile.value;
		const config = await serveSettingApi.set('imageCompress', field, value);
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
</style>
