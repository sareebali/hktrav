export const THEMES = ['system', 'light', 'dark']
const KEY = 'theme:v1'

function apply(mode) {
  if (mode === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = mode
}

export function readTheme() {
  let saved
  try {
    saved = localStorage.getItem(KEY)
  } catch {
    // Storage blocked: follow the system.
  }
  const mode = THEMES.includes(saved) ? saved : 'system'
  apply(mode)
  return mode
}

export function setTheme(mode) {
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    // The choice applies until the page closes.
  }
  apply(mode)
}
