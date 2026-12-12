import { provide, ref, type InjectionKey, type Ref } from 'vue'

export const mobileHeaderActionsKey: InjectionKey<Ref<HTMLElement | null>> = Symbol('mobile-header-actions')
export const mobileHeaderMenuKey: InjectionKey<Ref<boolean>> = Symbol('mobile-header-menu')

export function provideMobileHeaderActions(menuOpen: Ref<boolean>) {
	const target = ref<HTMLElement | null>(null)
	provide(mobileHeaderActionsKey, target)
	provide(mobileHeaderMenuKey, menuOpen)
	return target
}
