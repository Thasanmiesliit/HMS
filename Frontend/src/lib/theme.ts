// Light / dark theme. Dark is the default (it is the Figma design). The choice is remembered in this browser (localStorage may be blocked, so every access is wrapped).
export type Theme = 'dark' | 'light'
const KEY = 'hms_theme'

export function getTheme(): Theme {
  const t = document.documentElement.dataset.theme
  return t === 'light' ? 'light' : 'dark'
}

export function initTheme() {
  let t: Theme = 'dark'
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'light' || saved === 'dark') t = saved
  } catch { /* ignore */ }
  document.documentElement.dataset.theme = t
}

export function setTheme(t: Theme) {
  document.documentElement.dataset.theme = t
  try { localStorage.setItem(KEY, t) } catch { /* ignore */ }
}
