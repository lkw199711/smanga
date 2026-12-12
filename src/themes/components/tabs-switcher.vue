<template>
	<div
		:class="segmented ? 't-segmented-tabs' : ['t-tabs', `t-tabs--${variant}`]"
		:data-variant="segmented ? variant : undefined"
	>
		<button
			v-for="tab in tabs"
			:key="tab.value"
			type="button"
			:class="segmented ? 't-segmented-tab' : ['t-tab', { 't-tab--active': tab.value === modelValue }]"
			:aria-pressed="segmented ? tab.value === modelValue : undefined"
			@click="emit('update:modelValue', tab.value)"
		>
			{{ tab.label }}
			<span v-if="tab.count !== undefined && tab.value === modelValue" class="t-tab__badge">
				{{ tab.count }}
			</span>
		</button>
	</div>
</template>

<script lang="ts" setup>
defineProps<{
	tabs: { label: string; value: string; count?: number }[]
	modelValue: string
	variant?: 'A' | 'B' | 'D'
	segmented?: boolean
}>()

const emit = defineEmits<{
	(e: 'update:modelValue', value: string): void
}>()
</script>

<style scoped>
/* ===== 容器 ===== */
.t-tabs {
	display: flex;
	gap: 0.4rem;
	margin-bottom: 1.8rem;
}

.t-segmented-tabs {
	--segment-text: var(--list-control-text, #1f2937);
	--segment-accent: var(--list-control-accent, #2563eb);
	display: inline-grid;
	grid-auto-flow: column;
	grid-auto-columns: 1fr;
	vertical-align: top;
	gap: 0.3rem;
	padding: 0.3rem;
	border: 1px solid color-mix(in srgb, var(--segment-text) 13%, transparent);
	border-radius: 1.1rem;
	background: color-mix(in srgb, var(--segment-text) 4%, transparent);
}

.t-segmented-tabs[data-variant='B'] {
	--segment-accent: var(--sb-accent, #7e22ce);
}

.t-segmented-tab {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 0.6rem;
	min-width: 7.8rem;
	min-height: 3.2rem;
	padding: 0.4rem 1.2rem;
	border: 1px solid transparent;
	border-radius: 0.8rem;
	background: transparent;
	color: var(--segment-text);
	font: inherit;
	font-size: 1.35rem;
	font-weight: 500;
	line-height: 1.3;
	white-space: nowrap;
	cursor: pointer;
}

.t-segmented-tab:hover:not(:disabled) {
	background: color-mix(in srgb, var(--segment-text) 6%, transparent);
}

.t-segmented-tab[aria-pressed='true'] {
	border-color: color-mix(in srgb, var(--segment-accent) 22%, transparent);
	background: color-mix(in srgb, var(--segment-accent) 12%, transparent);
	color: var(--segment-accent);
	font-weight: 600;
}

.t-segmented-tab:focus-visible {
	outline: 2px solid var(--segment-accent);
	outline-offset: -2px;
}

.t-segmented-tab:disabled { cursor: default; }

/* ===== Theme A: 下划线风格 ===== */
.t-tabs--A {
	border-bottom: 0.2rem solid #f3f4f6;
}

.t-tabs--A .t-tab {
	position: relative;
	display: inline-flex;
	align-items: center;
	gap: 0.6rem;
	padding: 1.2rem 2.2rem;
	font-size: 1.4rem;
	font-weight: 500;
	color: #9ca3af;
	background: none;
	border: none;
	border-bottom: 0.2rem solid transparent;
	margin-bottom: -0.2rem;
	cursor: pointer;
	transition: color 0.2s, border-color 0.2s;
	outline: none;
	white-space: nowrap;
}

.t-tabs--A .t-tab:hover {
	color: #6b7280;
}

.t-tabs--A .t-tab--active {
	color: #2563eb;
	font-weight: 600;
	border-bottom-color: #2563eb;
}

.t-tabs--A .t-tab__badge {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: 2rem;
	height: 2rem;
	padding: 0 0.6rem;
	font-size: 1.1rem;
	font-weight: 600;
	line-height: 1;
	border-radius: 1rem;
	background: #dbeafe;
	color: #2563eb;
}

/* ===== Theme B: 下划线风格（同 A） ===== */
.t-tabs--B {
	border-bottom: 0.2rem solid rgba(0, 0, 0, 0.08);
}

.t-tabs--B .t-tab {
	position: relative;
	display: inline-flex;
	align-items: center;
	gap: 0.6rem;
	padding: 1.2rem 2.2rem;
	font-size: 1.4rem;
	font-weight: 500;
	color: #9ca3af;
	background: none;
	border: none;
	border-bottom: 0.2rem solid transparent;
	margin-bottom: -0.2rem;
	cursor: pointer;
	transition: color 0.2s, border-color 0.2s;
	outline: none;
	white-space: nowrap;
}

.t-tabs--B .t-tab:hover {
	color: #6b7280;
}

.t-tabs--B .t-tab--active {
	color: #a855f7;
	font-weight: 600;
	border-bottom-color: #a855f7;
}

.t-tabs--B .t-tab__badge {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: 2rem;
	height: 2rem;
	padding: 0 0.6rem;
	font-size: 1.1rem;
	font-weight: 600;
	line-height: 1;
	border-radius: 1rem;
	background: rgba(168, 85, 247, 0.15);
	color: #a855f7;
}

/* ===== Theme D: 下划线风格 + CSS变量 ===== */
.t-tabs--D {
	border-bottom: 0.2rem solid var(--border);
}

.t-tabs--D .t-tab {
	position: relative;
	display: inline-flex;
	align-items: center;
	gap: 0.6rem;
	padding: 1.2rem 2.2rem;
	font-size: 1.4rem;
	font-weight: 500;
	color: var(--fg2);
	background: none;
	border: none;
	border-bottom: 0.2rem solid transparent;
	margin-bottom: -0.2rem;
	cursor: pointer;
	transition: color 0.2s, border-color 0.2s;
	outline: none;
	white-space: nowrap;
}

.t-tabs--D .t-tab:hover {
	color: var(--fg);
}

.t-tabs--D .t-tab--active {
	color: var(--accent);
	font-weight: 600;
	border-bottom-color: var(--accent);
}

.t-tabs--D .t-tab__badge {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: 2rem;
	height: 2rem;
	padding: 0 0.6rem;
	font-size: 1.1rem;
	font-weight: 600;
	line-height: 1;
	border-radius: 1rem;
	background: var(--bg2);
	color: var(--accent);
}
</style>
