import { defineStore } from "pinia"

export type SearchType = 'manga' | 'chapter'

function emptyPosition() {
    return { page: 1, pageSize: 0 }
}

function emptyQuery() {
    return { text: '', orderBy: '' }
}

const useSearchStore = defineStore('search', {
    state: () => ({
        searchText: '',
        searchType: 'manga' as SearchType,
        positions: { manga: emptyPosition(), chapter: emptyPosition() },
        lastQuery: { manga: emptyQuery(), chapter: emptyQuery() },
        submission: 0,
    }),
    actions: {
        resetSearch(type: SearchType) {
            this.positions[type] = emptyPosition()
            this.lastQuery[type] = emptyQuery()
        },
        submitSearch(text: string, type: SearchType) {
            this.resetSearch(type)
            this.searchText = text
            this.searchType = type
            this.submission++
        },
    },
})

export default useSearchStore;
