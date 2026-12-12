import { provide, ref, type InjectionKey, type Ref } from 'vue'

export const mobileHeaderActionsKey: InjectionKey<Ref<HTMLElement | null>> = Symbol('mobile-header-actions')

export function provideMobileHeaderActions() {
	const target = ref<HTMLElement | null>(null)
	provide(mobileHeaderActionsKey, target)
	return target
}
