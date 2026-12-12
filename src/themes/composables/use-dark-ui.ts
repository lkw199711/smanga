import { onBeforeUnmount, watchEffect } from 'vue'
import { preferencesStore } from '@/store/preferences'
import '../manage-dark-overrides.css'

export function useDarkUi() {
	const root = document.documentElement
	watchEffect(() => {
		const dark = preferencesStore.shellTheme === 'D'
			? preferencesStore.themeDColor === 'dark'
			: preferencesStore.colorTheme === 'dark'
		// Dialogs and select poppers can be teleported out of the themed layout.
		root.classList.toggle('smanga-dark-ui', dark)
	})
	onBeforeUnmount(() => root.classList.remove('smanga-dark-ui'))
}
