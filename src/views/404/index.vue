<template>
  <main class="not-found" :data-theme="preferencesStore.shellTheme" :style="themeDStyle">
    <div class="not-found-card">
      <div class="not-found-art">
        <span class="not-found-book" aria-hidden="true"><Reading /></span>
        <span class="not-found-code">404</span>
      </div>
      <h1>{{ pageText('title') }}</h1>
      <p>{{ pageText('description') }}</p>
      <RouterLink class="not-found-home" :to="{ name: 't-home' }" replace>
        <House aria-hidden="true" />
        {{ pageText('home') }}
      </RouterLink>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { House, Reading } from '@element-plus/icons-vue'
import { preferencesStore } from '@/store/preferences'
import { themeDPalette } from '@/views/theme-d/palette'

const { t, availableLocales } = useI18n({ useScope: 'global' })

function pageText(key: string) {
  const language = preferencesStore.language
  const locale = availableLocales.includes(language) ? language : 'zhCn'
  return t(`notFound.${key}`, {}, { locale })
}

const themeDStyle = computed(() => {
  if (preferencesStore.shellTheme !== 'D') return undefined

  const palette = themeDPalette.find(({ key }) => key === preferencesStore.themeDColor) ?? themeDPalette[0]
  return {
    '--not-found-d-accent': palette.primary,
    '--not-found-d-back': palette.back,
  }
})
</script>

<style scoped>
.not-found {
  --not-found-back: var(--s-back-soft-original, #f9f9f9);
  --not-found-surface: #fff;
  --not-found-text: #171717;
  --not-found-muted: #555;
  --not-found-accent: var(--s-button, #409eff);
  --not-found-glow: #7c3aed;
  --not-found-action: color-mix(in srgb, var(--not-found-accent) 70%, #000);
  --not-found-action-text: #fff;
  --not-found-radius: 1.6rem;

  display: grid;
  place-items: center;
  box-sizing: border-box;
  min-height: 100vh;
  min-height: 100dvh;
  padding: max(2rem, env(safe-area-inset-top)) max(1.6rem, env(safe-area-inset-right))
    max(2rem, env(safe-area-inset-bottom)) max(1.6rem, env(safe-area-inset-left));
  color: var(--not-found-text);
  background:
    radial-gradient(ellipse at 18% 12%, color-mix(in srgb, var(--not-found-accent) 15%, transparent), transparent 52%),
    radial-gradient(ellipse at 85% 90%, color-mix(in srgb, var(--not-found-glow) 12%, transparent), transparent 48%),
    var(--not-found-back);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.not-found[data-theme='B'] {
  --not-found-back: #f5f2ff;
  --not-found-accent: #8b5cf6;
  --not-found-glow: #ec4899;
  --not-found-radius: 2.4rem;
}

.not-found[data-theme='D'] {
  --not-found-accent: var(--not-found-d-accent);
  --not-found-back: var(--not-found-d-back);
  --not-found-glow: var(--not-found-accent);
}

html.smanga-dark-ui .not-found {
  --not-found-back: #0f172a;
  --not-found-surface: #1e293b;
  --not-found-text: #e5e7eb;
  --not-found-muted: #cbd5e1;
  --not-found-accent: #60a5fa;
  --not-found-action: var(--not-found-accent);
  --not-found-action-text: #0f172a;
  color-scheme: dark;
}

html.smanga-dark-ui .not-found[data-theme='B'] {
  --not-found-accent: #a5b4fc;
  --not-found-glow: #f0abfc;
}

html.smanga-dark-ui .not-found[data-theme='D'] {
  --not-found-back: var(--not-found-d-back);
  --not-found-surface: #161a20;
  --not-found-text: #e6e8eb;
  --not-found-muted: #9aa3ae;
  --not-found-accent: var(--not-found-d-accent);
}

.not-found-card {
  box-sizing: border-box;
  width: 100%;
  max-width: 46rem;
  padding: clamp(1.8rem, 5vw, 3.2rem);
  border: 1px solid color-mix(in srgb, var(--not-found-text) 10%, transparent);
  border-radius: var(--not-found-radius);
  background: var(--not-found-surface);
  box-shadow: 0 1.6rem 4.8rem color-mix(in srgb, var(--not-found-accent) 12%, transparent);
  text-align: center;
}

.not-found-art {
  display: grid;
  justify-items: center;
  gap: 0.4rem;
  padding: 1.6rem 0 1.2rem;
  border: 1px solid color-mix(in srgb, var(--not-found-accent) 16%, transparent);
  border-radius: calc(var(--not-found-radius) - 0.4rem);
  background:
    radial-gradient(circle, color-mix(in srgb, var(--not-found-accent) 19%, transparent) 1px, transparent 1.5px) center / 1.4rem 1.4rem,
    linear-gradient(135deg, color-mix(in srgb, var(--not-found-accent) 12%, var(--not-found-surface)), var(--not-found-surface));
  color: var(--not-found-action);
}

.not-found-book {
  display: grid;
  place-items: center;
  width: 4.2rem;
  height: 4.2rem;
  border: 1px solid color-mix(in srgb, var(--not-found-accent) 20%, transparent);
  border-radius: 1.2rem;
  background: var(--not-found-surface);
  transform: rotate(-8deg);
}

.not-found-book svg {
  width: 2.4rem;
  height: 2.4rem;
}

.not-found-code {
  font-size: clamp(5.2rem, 13vw, 7.2rem);
  font-weight: 800;
  line-height: 1;
}

h1 {
  margin-top: 2.2rem;
  font-size: clamp(2.2rem, 5vw, 2.8rem);
  font-weight: 700;
  line-height: 1.3;
}

p {
  margin-top: 0.8rem;
  color: var(--not-found-muted);
  line-height: 1.6;
}

.not-found-home {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.8rem;
  box-sizing: border-box;
  min-height: 4.4rem;
  margin-top: 2.4rem;
  padding: 0.8rem 1.8rem;
  border-radius: calc(var(--not-found-radius) - 0.6rem);
  background: var(--not-found-action);
  color: var(--not-found-action-text);
  font-weight: 600;
  text-decoration: none;
}

.not-found-home:hover {
  background: color-mix(in srgb, var(--not-found-action) 90%, #000);
}

.not-found-home:focus-visible {
  outline: 2px solid var(--not-found-action);
  outline-offset: 3px;
}

.not-found-home svg {
  width: 1.8rem;
  height: 1.8rem;
}
</style>
