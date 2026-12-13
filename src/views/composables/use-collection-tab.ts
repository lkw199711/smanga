import { provide, ref, type InjectionKey, type Ref } from 'vue'

export type CollectionTab = 'manga' | 'chapter'

export const collectionTabKey: InjectionKey<Ref<CollectionTab>> = Symbol('collection-tab')

export function provideCollectionTab() {
	const tab = ref<CollectionTab>('manga')
	provide(collectionTabKey, tab)
	return tab
}
