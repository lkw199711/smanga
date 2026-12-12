import { defineStore } from 'pinia'

export default defineStore('legacy-tag-list', {
    state: () => ({
        selectedTagIds: [] as number[],
        page: 1,
        pageSize: 0,
    }),
})
