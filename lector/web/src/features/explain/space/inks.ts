import { Press } from '../../../shared/engines'
import { look } from '../../../shared/settings/look'
import { useStore } from '../../../shared/store'
import { mix } from './shell'

/* The inks of the parts of a fractal, one after another, in every look. Red is kept for what is wrong. */
const { clay, green, yellow, blue } = Press.INK
const INKS: Record<string, string[]> = {
  kolaz: [clay, green, yellow, blue], porcelana: ['#c07d52', '#1f9d61', '#b08a1e', '#4f74b8'], grafit: ['#e0a27c', '#7ed0a2', '#f2bd73', '#8fb2e6'],
  tusze: ['#1f27a8', '#ff5c39'], current: ['#ff9f6b', '#19c37d', '#ffb400', '#4d8dff'],
}
/** The inks of the parts, one after another. */
export const useInks = (): string[] => INKS[useStore(look)]
export const inkOf = (inks: string[], at: string): string => inks[(Number(at.split('.').at(-1)) - 1) % inks.length]
/** For thin lines on paper the inks are darker, or nobody would see the light ones. */
export const linesOf = (inks: string[], dark: boolean): string[] => (dark ? inks : inks.map((x) => mix(x, '#1a1917', 0.24)))
export const useDark = (): boolean => { const kind = useStore(look); return kind === 'grafit' || kind === 'current' }
/** What can be read on a full ink: dark letters, and light ones only on a dark ink. */
export const onInk = (ink: string): string => { const [r, g, b] = [1, 3, 5].map((i) => (parseInt(ink.slice(i, i + 2), 16) / 255) ** 2.2); return 0.21 * r + 0.72 * g + 0.07 * b > 0.18 ? '#1a1917' : '#ffffff' }
