import { computed, reactive } from 'vue'
import { isAxiosError } from 'axios'
import { ElMessage } from 'element-plus'
import pathApi from '@/api/path'
import i18n from '@/i18n'
import { useSessionStore } from '@/store/session'
import { showThemeConfirm } from '@/themes/components/theme-alert'

export function usePathMetadataRefresh() {
  const session = useSessionStore()
  const canRefreshMetadata = computed(() => session.isAdmin)
  const submitting = reactive(new Set<number>())
  const { t } = i18n.global

  async function refreshMetadata({ pathId, pathContent }: { pathId: number; pathContent: string }) {
    if (!canRefreshMetadata.value || submitting.has(pathId)) return
    submitting.add(pathId)
    try {
      const confirmed = await showThemeConfirm(t('path.confirm.reloadMeta', { path: pathContent }))
      if (confirmed) await pathApi.reload_meta(pathId)
    } catch (error) {
      if (!isAxiosError(error) || !error.response?.data?.message) {
        ElMessage.error(t('path.warning.reloadMeta'))
      }
    } finally {
      submitting.delete(pathId)
    }
  }

  return { canRefreshMetadata, submitting, refreshMetadata }
}
