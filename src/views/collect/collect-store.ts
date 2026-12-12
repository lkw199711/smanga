import { defineStore } from "pinia"
const useSearchStore = defineStore('collect', {
    state: () => ({
        searchText: '',
        searchType: 'manga',
        collectType: 'manga' as 'manga' | 'chapter',
        positions: {
            manga: { page: 1, pageSize: 0 },
            chapter: { page: 1, pageSize: 0 },
        },
    }),
    getters: {},
    actions: {},
})

export default useSearchStore;