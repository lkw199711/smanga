import { createApp, defineComponent, h } from 'vue'
import { usePagedReaderNavigation } from '@/views/browse-view/composables/use-paged-reader-navigation'

const calls = { previous: 0, next: 0, toggled: 0 }

const app = createApp(defineComponent({
  setup() {
    usePagedReaderNavigation({
      previous: () => { calls.previous++ },
      next: () => { calls.next++ },
      canPrevious: () => true,
      canNext: () => true,
      toggleControls: () => { calls.toggled++ },
      isReversed: () => false,
    })
    return () => h('div', { id: 'reader-surface', class: 'reader-surface' }, 'Reader')
  },
}))

app.mount('#app')
Object.assign(window, { calls, ready: true })