export const THEME_STORAGE_KEY = 'cat-village:theme'

export type ThemeMode = 'light' | 'dark'

export const THEME_META_COLORS: Record<ThemeMode, string> = {
  light: '#FAF6EE',
  dark: '#1C1815',
}

export function readStoredTheme(): ThemeMode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'light'
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark'
      ? 'dark'
      : 'light'
  } catch {
    return 'light'
  }
}

export function writeStoredTheme(theme: ThemeMode): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Ignore storage quota or privacy-mode restrictions.
  }
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', THEME_META_COLORS[theme])
  }
}
