import { createStore, useStore } from './store'

/* Where somebody is. A page and a day are one step each, so the button of the browser, and on a phone the gesture, go back
   inside Lector and not out of it. The history holds the same words as that of the old page: {lector: place, was: key}. */
export type View = 'chats' | 'days' | 'trees' | 'new' | 'sets' | 'full' | 'atlas' | 'slides' | 'review' | 'patterns'
/** d: a day, a project or a lesson. s, c: a conversation, w: what is open beside it. p: it was opened by hand, and nothing newer than this takes its place. */
export interface Place { v: View; d?: string; s?: string; c?: string; w?: string; p?: string }
const VIEWS: View[] = ['chats', 'days', 'trees', 'new', 'sets', 'full', 'atlas', 'slides', 'review', 'patterns']

const key = (p: Place | null) => (p ? [p.v, p.d, p.s, p.c, p.w ? 'w' : ''].join('|') : '')
const HASH: Record<string, View> = { '#settings': 'sets', '#days': 'days', '#projects': 'atlas' }

export function readPlace(state: unknown): Place | null {
  const p = (state as { lector?: Partial<Place> } | null)?.lector
  if (!p || !VIEWS.includes(p.v as View)) return null
  const words = (['d', 's', 'c', 'w', 'p'] as const).filter((k) => typeof p[k] === 'string' && p[k]).map((k) => [k, p[k]])
  return { v: p.v as View, ...(Object.fromEntries(words) as Omit<Place, 'v'>) }
}

export const place = createStore<Place | null>(readPlace(history.state) ?? (HASH[location.hash] ? { v: HASH[location.hash] } : null))
export const usePlace = (): Place | null => useStore(place)

/* the old page reads the history too, and expects every word of a conversation */
const written = (p: Place) => (p.v === 'chats' ? { v: p.v, s: p.s ?? '', c: p.c ?? '', w: p.w ?? '', p: p.p ?? '' } : p)

/* what was open has been closed, and the browser is on its way one step back; steps that are taken meanwhile are written when it has arrived */
let back: (() => void)[] | null = null, pops = false
/** The history is being walked right now: whoever hears of the new place makes no step of it. */
export const isWalking = (): boolean => pops

/** self: Lector opened it by itself, so it is no step of its own. */
export function go(next: Place, self = false): void {
  const was = place.get()
  if (key(was) === key(next) && was?.p === next.p && was?.w === next.w) return
  const same = key(was) === key(next)
  const write = () => {
    try {
      if (was && !self && !same) history.pushState({ lector: written(next), was: key(was) }, '')
      else history.replaceState({ lector: written(next), was: (history.state as { was?: string } | null)?.was ?? '' }, '')
    } catch { /* inside another page there may be no history */ }
  }
  if (back) back.push(write)
  else write()
  place.set(next)
}
/** What was open beside the conversation has been closed by its own button: that is one step back, and no step of its own. */
export function leaveStep(): void {
  const was = place.get()
  if (!was?.w || back) return
  const { w, ...next } = was
  if (w && (history.state as { was?: string } | null)?.was === key(next)) { back = []; place.set(next); history.back() } else go(next, true)
}
window.addEventListener('popstate', (e) => {
  const next = readPlace(e.state), own = back
  back = null
  pops = true
  setTimeout(() => { pops = false })
  if (own) own.forEach((write) => write())
  else if (next) place.set(next)
})
window.addEventListener('hashchange', () => { const v = HASH[location.hash]; if (v) go({ v }) })
