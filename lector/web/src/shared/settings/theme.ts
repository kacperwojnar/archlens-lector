import { look } from './look'
import { settings } from './settings'

/* The program itself is light or dark. What it shows, an explanation or a lesson, has a look of its own (look.ts). On AR glasses
   black is what cannot be seen, so there all of it is black. */
export type Theme = 'auto' | 'light' | 'dark'
const COLOURS = { light: '#ffffff', dark: '#1d1e20', black: '#000000' }
const night = matchMedia('(prefers-color-scheme: dark)')

export function themeNow(): keyof typeof COLOURS {
  const { theme } = settings.get()
  if (look.get() === 'current') return 'black'
  if (theme === 'light' || theme === 'dark') return theme
  return night.matches || look.get() === 'grafit' ? 'dark' : 'light'
}
function show(): void {
  const now = themeNow()
  document.documentElement.dataset.app = now
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', COLOURS[now])
}
export function followTheme(): void {
  show()
  look.subscribe(show)
  settings.subscribe(show)
  night.addEventListener('change', show)
}
