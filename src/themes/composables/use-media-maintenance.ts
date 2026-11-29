import { computed, reactive } from 'vue'
import { isAxiosError } from 'axios'
import { ElMessage } from 'element-plus'
import mediaApi from '@/api/media'
import i18n from '@/i18n'
import { useSessionStore } from '@/store/session'
import { showThemeConfirm } from '@/themes/components/theme-alert'

type MediaAction = 'scan' | 'reloadMeta'

export function useMediaMaintenance() {
  const session = useSessionStore()
  const canMaintainMedia = computed(() => session.isAdmin)
  const mediaSubmitting = reactive(new Map<number, MediaAction>())
  const { t } = i18n.global

  async function submitMediaAction(action: MediaAction, { mediaId, mediaName }: { mediaId: number; mediaName: string }) {
    if (!canMaintainMedia.value || mediaSubmitting.has(mediaId)) return false
    mediaSubmitting.set(mediaId, action)
    try {
      if (!(await showThemeConfirm(t(`mediaManage.confirm.${action}`, { media: mediaName })))) return false
      if (action === 'scan') await mediaApi.scan(mediaId)
      else await mediaApi.reload_meta(mediaId)
      return true
    } catch (error) {
      if (!isAxiosError(error) || !error.response?.data?.message) {
        ElMessage.error(t('mediaManage.actionError'))
      }
      return false
    } finally {
      mediaSubmitting.delete(mediaId)
    }
  }

  return { canMaintainMedia, mediaSubmitting, submitMediaAction }
}
