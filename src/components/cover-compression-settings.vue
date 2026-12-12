<template>
	<div class="cover-compression-settings">
		<form @submit.prevent="save">
			<fieldset :disabled="saving || !loaded">
				<label><input v-model="enabled" type="checkbox" /> {{ $t('option.compression.coverEnabled') }}</label>
				<label>
					{{ $t('option.imageQuality') }}
					<select v-model="profile">
						<option v-for="value in coverProfiles" :key="value" :value="value">
							{{ $t(`option.imageQualityProfiles.${value}`) }}
						</option>
					</select>
				</label>
				<CompressionSizeFields v-if="profile === 'custom'" cover
					v-model:width="width" v-model:height="height" v-model:quality="quality" />
				<CompressionSizeFields v-else-if="preset" cover readonly
					:width="preset.maxWidth" :height="preset.maxHeight" :quality="preset.quality" />
				<label><input v-model="cacheEnabled" type="checkbox" /> {{ $t('option.compression.diskCache') }}</label>
				<label>
					{{ $t('option.compression.cacheLimit') }}
					<input v-model.number="cacheMaxMB" type="number" required min="64" max="1048576" step="1" />
				</label>
				<button type="submit" :disabled="!valid || status?.running">{{ $t('option.compression.apply') }}</button>
			</fieldset>
		</form>
		<div class="cover-actions">
			<button type="button" :disabled="!previewValid || previewBusy" @click="requestPreview(0)">
				{{ $t('option.compression.preview') }}
			</button>
			<button v-if="preview && preview.total > 1" type="button" :disabled="!previewValid || previewBusy"
				@click="requestPreview((preview.sampleOffset + 1) % preview.total)">
				{{ $t('option.compression.nextSample') }}
			</button>
		</div>
		<p v-if="previewError" role="status">{{ $t('option.compression.previewFailed') }}</p>
		<section v-if="preview" :aria-label="preview.mangaName">
			<p>{{ preview.mangaName }} · {{ $t('option.compression.savings', { percent: savings }) }}</p>
			<div class="cover-preview-grid">
				<figure>
					<img :src="preview.originalDataUrl" :alt="$t('option.imageQualityProfiles.original')" />
					<figcaption>{{ $t('option.imageQualityProfiles.original') }} ·
						{{ dimensions(preview.originalWidth, preview.originalHeight, preview.originalBytes, preview.originalFormat) }}</figcaption>
				</figure>
				<figure>
					<img :src="preview.compressedDataUrl" :alt="$t('option.compression.previewResult')" />
					<figcaption>{{ $t('option.compression.previewResult') }} ·
						{{ dimensions(preview.compressedWidth, preview.compressedHeight, preview.compressedBytes, preview.compressedFormat) }}</figcaption>
				</figure>
			</div>
			<p v-if="preview.fallbackOriginal">{{ $t('option.compression.fallback') }}</p>
		</section>
		<div class="cover-actions">
			<button class="cover-replace" type="button" :disabled="!loaded || maintenanceBusy || status?.running || saving"
				@click="updateCache('replace')">{{ $t('option.compression.replaceCache') }}</button>
			<button type="button" :disabled="!loaded || maintenanceBusy || status?.running || saving"
				@click="updateCache('clear')">{{ $t('option.compression.clearCache') }}</button>
		</div>
		<div v-if="status?.mode" class="cover-progress" role="status">
			<p>{{ $t(status.mode === 'clear' ? 'option.compression.clearCache' : 'option.compression.replaceCache') }} ·
				{{ $t(status.running ? 'option.compression.processing' : 'option.compression.finished') }}</p>
			<progress :value="status.total || !status.running ? status.processed : undefined" :max="status.total || 1" />
			<p>{{ $t('option.compression.progress', { ...status }) }}</p>
			<p v-if="status.error">{{ status.error }}</p>
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useI18n } from 'vue-i18n'
import serveSettingApi, { type CoverCacheMode, type CoverCacheStatus, type CoverPreview } from '@/api/serve-setting'
import CompressionSizeFields from '@/components/compression-size-fields.vue'
import { coverPresets, inIntegerRange } from '@/utils/compression-estimate'
import { applyCoverCompressionConfig, coverCompression, coverProfiles, type CoverProfile } from '@/utils/cover-compression'
import { refreshReaderCompressionAvailability } from '@/utils/reader-image-quality'

const { t } = useI18n()
const loaded = ref(false)
const saving = ref(false)
const enabled = ref(false)
const profile = ref<CoverProfile>('balanced')
const width = ref(480)
const height = ref(720)
const quality = ref(75)
const cacheEnabled = ref(true)
const cacheMaxMB = ref(1024)
const preview = ref<CoverPreview>()
const previewBusy = ref(false)
const previewError = ref(false)
const maintenanceBusy = ref(false)
const status = ref<CoverCacheStatus>()
const preset = computed(() => profile.value === 'original' || profile.value === 'custom' ? undefined : coverPresets[profile.value])
const previewValid = computed(() => profile.value !== 'custom' ||
	(inIntegerRange(width.value, 160, 1600) && inIntegerRange(height.value, 200, 2400) && inIntegerRange(quality.value, 40, 95)))
const valid = computed(() => previewValid.value && inIntegerRange(cacheMaxMB.value, 64, 1048576))
const savings = computed(() => preview.value
	? Math.round((1 - preview.value.compressedBytes / preview.value.originalBytes) * 100)
	: 0)
let disposed = false
let pollTimer: ReturnType<typeof setTimeout> | undefined
let previewTimer: ReturnType<typeof setTimeout> | undefined
let queuedSample: number | undefined
let selectedSample: number | undefined

const dimensions = (w: number, h: number, bytes: number, format: string) =>
	`${w} × ${h} px · ${(bytes / 1024).toFixed(1)} KB · ${format.toUpperCase()}`

async function requestPreview(sampleOffset: number) {
	if (!previewValid.value || disposed) return
	if (previewBusy.value) {
		queuedSample = sampleOffset
		return
	}
	selectedSample = sampleOffset
	previewBusy.value = true
	previewError.value = false
	try {
		const spec = profile.value === 'custom' ? {
			maxWidth: Number(width.value), maxHeight: Number(height.value), quality: Number(quality.value),
		} : {}
		const result = await serveSettingApi.previewCover({ profile: profile.value, sampleOffset, ...spec })
		if (!disposed) preview.value = result
	} catch {
		previewError.value = true
	} finally {
		previewBusy.value = false
		const next = queuedSample
		queuedSample = undefined
		if (next !== undefined) void requestPreview(next)
	}
}

watch([profile, width, height, quality], () => {
	clearTimeout(previewTimer)
	if (selectedSample !== undefined) {
		previewTimer = setTimeout(() => void requestPreview(selectedSample!), 350)
	}
})

async function save() {
	if (!valid.value || !loaded.value) return
	saving.value = true
	try {
		const section = {
			enabled: Number(enabled.value), profile: profile.value,
			cacheEnabled: Number(cacheEnabled.value), cacheMaxMB: Number(cacheMaxMB.value),
			...(profile.value === 'custom' && {
				maxWidth: Number(width.value), maxHeight: Number(height.value), quality: Number(quality.value),
			}),
		}
		const result = await serveSettingApi.setSection('coverCompress', section)
		if (result?.coverCompress) applyCoverCompressionConfig(result.coverCompress)
		await refreshReaderCompressionAvailability(true)
	} catch {
		ElMessage.error(t('option.imageCompressionSaveFailed'))
	} finally {
		saving.value = false
	}
}

function applyStatus(next: CoverCacheStatus) {
	if (disposed) return
	status.value = next
	if (coverCompression.value && next.cacheEpoch && next.cacheEpoch > coverCompression.value.cacheEpoch) {
		applyCoverCompressionConfig({ ...coverCompression.value, cacheEpoch: next.cacheEpoch })
		void refreshReaderCompressionAvailability(true)
	}
	clearTimeout(pollTimer)
	if (next.running) pollTimer = setTimeout(() => void poll(), 1000)
}

async function poll() {
	try {
		applyStatus(await serveSettingApi.coverCacheStatus())
	} catch {
		if (!disposed && status.value?.running) pollTimer = setTimeout(() => void poll(), 2000)
	}
}

async function updateCache(mode: CoverCacheMode) {
	if (mode === 'clear') {
		try { await ElMessageBox.confirm(t('option.compression.confirmClear')) } catch { return }
	}
	maintenanceBusy.value = true
	try {
		applyStatus(await serveSettingApi.updateCoverCache(mode))
	} catch {
		ElMessage.error(t('option.compression.maintenanceFailed'))
	} finally {
		maintenanceBusy.value = false
	}
}

onMounted(async () => {
	void poll()
	await refreshReaderCompressionAvailability(true)
	if (disposed || !coverCompression.value) return
	const config = coverCompression.value
	enabled.value = Boolean(config.enabled)
	profile.value = config.profile
	width.value = config.maxWidth
	height.value = config.maxHeight
	quality.value = config.quality
	cacheEnabled.value = config.cacheEnabled !== 0
	cacheMaxMB.value = config.cacheMaxMB ?? 1024
	loaded.value = true
})

onBeforeUnmount(() => {
	disposed = true
	clearTimeout(pollTimer)
	clearTimeout(previewTimer)
})
</script>

<style scoped>
.cover-compression-settings, fieldset { display: grid; gap: 1.1rem; }
fieldset { border: 0; padding: 0; margin: 0; }
fieldset label, .cover-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.7rem; }
fieldset button { justify-self: start; }
fieldset select, fieldset input[type=number] {
	font: inherit;
	color: var(--el-text-color-primary);
	background: var(--el-fill-color-blank);
	border: 1px solid var(--el-border-color);
	border-radius: 0.4rem;
	padding: 0.35rem 0.6rem;
}
fieldset input[type=number] { width: 11rem; }
button { font: inherit; padding: 0.35rem 0.65rem; }
.cover-replace { color: white; background: var(--el-color-primary); border: 1px solid var(--el-color-primary); border-radius: 0.35rem; }
button:disabled { opacity: 0.55; }
.cover-preview-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; max-width: 60rem; }
.cover-preview-grid figure { margin: 0; min-width: 0; }
.cover-preview-grid img { display: block; width: 100%; height: clamp(12rem, 28vw, 30rem); object-fit: contain; background: var(--el-fill-color); }
.cover-progress p { margin: 0.4rem 0; }
.cover-progress progress { width: min(100%, 32rem); }
</style>
