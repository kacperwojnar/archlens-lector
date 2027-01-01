import type { GuideTopic, Kept } from 'archlens:guide'
import { createStore, useStore } from '../store'
import { keep, kept, keyOf } from './storage'

export type Lang = 'pl' | 'en'
export type Provider = 'claude' | 'cursor'

/* One object under lector.v1.cfg, as it has always been. What nothing uses any more is listed too: it is part of the
   format, and nothing in it may get lost when one setting is changed. */
export interface Settings {
  lang: Lang
  plan: 'talk' | Provider
  quality: 'fast' | 'auto' | 'best'
  claude: boolean
  cursor: boolean
  sound: boolean
  follow: boolean
  rate: number
  voice: Record<Lang, string>
  /** what is a text for the model and not a switch: archlens:guide */
  wish: string
  guides: Partial<Record<GuideTopic, string>>
  saved: Kept[]
  [later: string]: unknown
}

export const DEFAULTS: Settings = {
  lang: 'pl', tell: 'aim', aim: 1, selfShot: false, toolsOff: [], answer: 'auto', draw: true, freehand: false, web: true, near: true, gist: true, wide: 'learn',
  memo: 'auto', wish: '', bar: false, view: 'auto', cards: false, long: 'page', mix: null, place: 'talk', worlds: [], real: 'names', sound: true, cc: true, capk: 1,
  voice: { pl: '', en: '' }, rate: 1, auto: true, follow: true, bell: false, claude: true, cursor: true, quiz: false, plan: 'talk',
  guides: {}, saved: [], quality: 'auto', level: 'beginner', alone: false, amount: 'mid', theme: 'auto', library: 'list',
}
export const RATES = [0.8, 1, 1.25, 1.5]

type Loose = Record<string, unknown>

/** What was chosen in the bars and rows of the first versions, before there was one object. */
function fromFirstVersions(): Settings {
  const set = kept<Loose>('set', {}), learn = kept<Loose>('learn', {}), rate = Number(set.rate) || 1
  const out: Settings = { ...DEFAULTS, voice: { pl: '', en: '' } }
  if (kept<string>('talkLang', '') === 'en') out.lang = 'en'
  out.rate = RATES.reduce((a, b) => (Math.abs(b - rate) < Math.abs(a - rate) ? b : a))
  if (typeof set.voice === 'string' && set.voice) out.voice[set.lang === 'pl' ? 'pl' : 'en'] = set.voice
  if (set.provider === 'cursor') out.plan = 'cursor'
  if (set.tier === 'complex') out.quality = 'best'
  if (['beginner', 'intermediate', 'advanced'].includes(String(set.lvl))) out.level = set.lvl
  if (learn.auto === 'off') out.auto = false
  if (learn.cc === 'off') out.cc = false
  if (kept<boolean>('talkSound', true) === false) out.sound = false
  return out
}

export function readSettings(): Settings {
  const mine = kept<Partial<Settings> | null>('cfg', null)
  if (!mine || typeof mine !== 'object') return fromFirstVersions()
  /* "choose for me" was a deck of cards once; now it is one answer in place */
  const older = mine.aim ? {} : { aim: 1, ...(mine.tell === 'show' || !mine.tell ? { tell: 'aim' } : {}) }
  return { ...DEFAULTS, ...mine, ...older, voice: { ...DEFAULTS.voice, ...mine.voice } }
}

export const settings = createStore<Settings>(readSettings())
export const useSettings = (): Settings => useStore(settings)

const listeners = new Set<(name: string, value: unknown) => void>()
/** Hears what somebody has chosen on this page, not what came from elsewhere. */
export function onChosen(heard: (name: string, value: unknown) => void): () => void {
  listeners.add(heard)
  return () => listeners.delete(heard)
}

/** told: it came from the file that archlens shares, so it does not go back there. */
export function choose<K extends keyof Settings>(name: K, value: Settings[K], told = false): void {
  /* another tab may have written meanwhile: one setting changes, the others stay as they lie */
  const lies = kept<unknown>('cfg', null)
  const next = { ...(lies ? readSettings() : settings.get()), [name]: value }
  settings.set(next)
  keep('cfg', next)
  if (!told) listeners.forEach((heard) => heard(String(name), value))
}

window.addEventListener('storage', (e) => {
  if (e.key === keyOf('cfg')) settings.set(readSettings())
})
