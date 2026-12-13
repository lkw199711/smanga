import { computed, ref } from 'vue'
import { userConfig } from '@/store'
import type { TagMatchMode } from '@/type/tag'
import { sessionStorageCache, STORAGE_KEYS } from '@/utils/persistence'
import { normalizeTagMatchMode } from '@/utils/user-config'

const storedMode = sessionStorageCache.get(STORAGE_KEYS.tagFilterMatchMode)
const sessionOverride = ref<TagMatchMode | null>(
  storedMode === 'union' || storedMode === 'intersection' ? storedMode : null,
)

export const effectiveTagMatchMode = computed(
  () => sessionOverride.value ?? normalizeTagMatchMode(userConfig.tagFilterMatchMode),
)

export function setSessionTagMatchMode(mode: TagMatchMode) {
  sessionOverride.value = mode
  sessionStorageCache.set(STORAGE_KEYS.tagFilterMatchMode, mode)
}

export function clearSessionTagMatchMode() {
  sessionOverride.value = null
  sessionStorageCache.remove(STORAGE_KEYS.tagFilterMatchMode)
}
