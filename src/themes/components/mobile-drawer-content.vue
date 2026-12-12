<template>
	<div class="mobile-drawer-content" @click="showAccountMenu = false" @keydown.esc="closeAccountMenu">
		<div class="drawer-account">
			<span class="drawer-avatar" aria-hidden="true">
				<img v-if="avatarUrl" :src="avatarUrl" alt="" />
				<span v-else>{{ userName?.charAt(0) || 'U' }}</span>
			</span>
			<span class="drawer-account-name">{{ userName || '未登录' }}</span>
			<div class="drawer-account-actions">
				<button
					ref="accountMenuButton"
					type="button"
					class="drawer-button drawer-icon-button drawer-account-toggle"
					aria-label="账号菜单"
					:aria-expanded="showAccountMenu"
					@click.stop="showAccountMenu = !showAccountMenu"
				>
					<span aria-hidden="true">▾</span>
				</button>
				<div v-if="showAccountMenu" class="drawer-account-menu">
					<button type="button" class="drawer-button" @click="emit('settings')">设置</button>
					<button type="button" class="drawer-button drawer-logout" @click="emit('logout')">登出</button>
				</div>
			</div>
			<button
				type="button"
				class="drawer-button drawer-icon-button drawer-appearance"
				:title="darkMode ? '切换到亮色模式' : '切换到暗色模式'"
				:aria-label="darkMode ? '切换到亮色模式' : '切换到暗色模式'"
				@click="emit('toggle-dark')"
			>
				<span aria-hidden="true">{{ darkMode ? '☀️' : '🌙' }}</span>
			</button>
		</div>

		<div class="drawer-scroll">
			<slot />
		</div>
	</div>
</template>

<script lang="ts" setup>
import { ref } from 'vue'

defineProps<{
	userName?: string
	avatarUrl: string
	darkMode: boolean
}>()

const emit = defineEmits<{
	settings: []
	'toggle-dark': []
	logout: []
}>()

const showAccountMenu = ref(false)
const accountMenuButton = ref<HTMLButtonElement>()

function closeAccountMenu(event: KeyboardEvent) {
	if (!showAccountMenu.value) return
	event.stopPropagation()
	showAccountMenu.value = false
	accountMenuButton.value?.focus()
}
</script>

<style scoped>
.mobile-drawer-content {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	padding-inline: var(--mobile-drawer-padding, 0);
	padding-bottom: env(safe-area-inset-bottom, 0px);
	color: var(--mobile-drawer-text, #171717);
}

.drawer-scroll {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	overscroll-behavior: contain;
}

.drawer-button {
	display: flex;
	align-items: center;
	gap: 0.8rem;
	width: 100%;
	min-height: 4.4rem;
	padding: 0.6rem 0.8rem;
	border: 0;
	border-radius: 0.8rem;
	background: transparent;
	color: inherit;
	font: inherit;
	text-align: start;
	cursor: pointer;
}

.drawer-button:active {
	background: var(--mobile-drawer-hover, #f3f4f6);
}

.drawer-button:focus-visible {
	outline: 2px solid var(--mobile-drawer-accent, #2563eb);
	outline-offset: -2px;
}

.drawer-account {
	display: flex;
	align-items: center;
	flex-shrink: 0;
	gap: 0.4rem;
	margin-bottom: 0.4rem;
	padding-inline-start: 0.8rem;
}

.drawer-avatar {
	display: grid;
	flex-shrink: 0;
	width: 3.6rem;
	height: 3.6rem;
	place-items: center;
	overflow: hidden;
	border-radius: 50%;
	background: var(--mobile-drawer-avatar, #4f46e5);
	color: var(--mobile-drawer-avatar-text, #fff);
	font-weight: 600;
}

.drawer-avatar img {
	width: 100%;
	height: 100%;
	object-fit: cover;
}

.drawer-account-name {
	flex: 1;
	min-width: 0;
	margin-inline-start: 0.4rem;
	overflow: hidden;
	font-weight: 600;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.drawer-account-actions {
	position: relative;
}

.drawer-icon-button {
	justify-content: center;
	flex-shrink: 0;
	width: 4.4rem;
	padding: 0;
	font-size: 1.8rem;
}

.drawer-account-toggle {
	color: var(--mobile-drawer-muted, #64748b);
}

.drawer-account-menu {
	position: absolute;
	inset-block-start: 100%;
	inset-inline-end: 0;
	z-index: 1;
	min-width: 11rem;
	padding: 0.4rem;
	border: 1px solid var(--mobile-drawer-border, #e5e7eb);
	border-radius: 0.8rem;
	background: var(--mobile-drawer-surface, #fff);
	box-shadow: 0 0.6rem 1.8rem rgba(0, 0, 0, 0.16);
}

.drawer-logout {
	color: var(--mobile-drawer-danger, #b91c1c);
}
</style>
