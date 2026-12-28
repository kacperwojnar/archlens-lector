import { createStore, useStore } from './store'

/* Where somebody is. A page and a day are one step each, so the button of the browser, and on a phone the gesture, go back
   inside Lector and not out of it. The history holds the same words as that of the old page: {lector: place, was: key}. */
export type View = 'chats' | 'days' | 'trees' | 'new' | 'sets' | 'full' | 'atlas' | 'slides' | 'review' | 'patterns'
/** d: a day, a project or a lesson. s, c: a conversation. p: it was opened by hand, and nothing newer than this takes its place. */
export interface Place { v: View; d?: string; s?: string; c?: string; p?: string }
const VIEWS: View[] = ['chats', 'days', 'trees', 'new', 'sets', 'full', 'atlas', 'slides', 'review', 'patterns']

const key = (p: Place | null) => (p ? [p.v, p.d, p.s, p.c].join('|') : '')
const HASH: Record<string, View> = { '#settings': 'sets', '#days': 'days', '#projects': 'atlas' }

export function readPlace(state: unknown): Place | null {
  const p = (state as { lector?: Partial<Place> } | null)?.lector
  if (!p || !VIEWS.includes(p.v as View)) return null
  const words = (['d', 's', 'c', 'p'] as const).filter((k) => typeof p[k] === 'string' && p[k]).map((k) => [k, p[k]])
  return { v: p.v as View, ...(Object.fromEntries(words) as Omit<Place, 'v'>) }
}

export const place = createStore<Place | null>(readPlace(history.state) ?? (HASH[location.hash] ? { v: HASH[location.hash] } : null))
export const usePlace = (): Place | null => useStore(place)

/** self: Lector opened it by itself, so it is no step of its own. */
export function go(next: Place, self = false): void {
  const was = place.get()
  if (key(was) === key(next) && was?.p === next.p) return
  const same = key(was) === key(next)
  try {
    if (was && !self && !same) history.pushState({ lector: next, was: key(was) }, '')
    else history.replaceState({ lector: next, was: (history.state as { was?: string } | null)?.was ?? '' }, '')
  } catch { /* inside another page there may be no history */ }
  place.set(next)
}

window.addEventListener('popstate', (e) => {
  const next = readPlace(e.state)
  if (next) place.set(next)
})

/* ---- until every part is here, the old page shows the others ----
   It opens at the place that lies in the history when it is loaded. So a step of its own is made for it: this page is opened
   once more with the place in its address, puts it into the history and hands over. The way back leads here again. */
export interface OldPlace { v: View; s?: string; c?: string; d?: string }

export function openOld(at: OldPlace): void {
  location.assign(`${location.pathname}?old=${encodeURIComponent(JSON.stringify(at))}`)
}

/** true when this page was opened only to hand over. */
export function handedOver(): boolean {
  const text = new URLSearchParams(location.search).get('old')
  if (!text) return false
  let at: Record<string, unknown>
  try { at = JSON.parse(text) as Record<string, unknown> } catch { return false }
  if (!at || !VIEWS.includes(at.v as View)) return false
  const s = (k: string) => (typeof at[k] === 'string' ? (at[k] as string) : '')
  /* p: '~' keeps this conversation open although another one is newer */
  const lector = at.v === 'chats' ? { v: 'chats', s: s('s'), c: s('c'), w: '', p: '~' } : { v: at.v === 'full' ? 'sets' : at.v, d: s('d') }
  history.replaceState({ lector, was: '' }, '', './')
  location.reload()
  return true
}
