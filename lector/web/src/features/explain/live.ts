import type { Api, ShotPlace } from '../../shared/engines'
import { createStore } from '../../shared/store'
import type { Place } from '../conversations'
import type { Facts, Session } from './know'
import { session } from './session'

/* The short answers of the open conversation. shot.js draws one and leads it; here is where it stands, what the model may know, and
   what is kept. One that is being written goes on when another conversation is opened, and is kept with its own. */
export interface Live { s: Session; d: ShotPlace; api: Api; facts: Facts; follow: boolean; grows: ResizeObserver }
export const live = new Map<string, Live>()
const last = { id: '' } // the answer that was asked for last: keys and further questions go there
export const lead = (id: string): void => { last.id = id }
export const leads = (id: string): boolean => last.id === id

/** Where answers stand in the open conversation, by the message. */
export const places = createStore<Record<string, Place[]>>({})
export function show(): void {
  const out: Record<string, Place[]> = {}
  for (const d of session.get()?.tree.places ?? []) if (!d.node) (out[d.turn] ??= []).push({ id: d.id, frag: d.frag })
  places.set(out)
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const room = () => document.getElementById('tkScroll')
export function remove(x: Live): void {
  x.api.drop()
  x.grows.disconnect()
  live.delete(x.d.id)
}
export function forget(x: Live): void {
  x.s.tree.gone.add(x.d.id)
  x.s.tree.places = x.s.tree.places.filter((d) => d !== x.d)
  remove(x)
  show()
}

export function drop(s: Session, d: ShotPlace): void {
  const x = live.get(d.id)
  if (x) remove(x)
  s.tree.gone.add(d.id)
  s.tree.places = s.tree.places.filter((y) => y !== d)
}

/** The answer comes to the eyes: all of it when there is room, else from its beginning. */
export function see(x: Live): void {
  const box = room()
  if (!box?.contains(x.api.root)) return
  const r = x.api.root.getBoundingClientRect(), b = box.getBoundingClientRect(), low = r.bottom - b.bottom + 14, high = r.top - b.top - 56
  const by = high < 0 ? high : low > 0 ? Math.min(low, high) : 0
  if (Math.abs(by) > 2) box.scrollBy({ top: by, behavior: still() ? 'auto' : 'smooth' })
}
/** Somebody scrolls: from now on they lead. */
export const letGo = (): void => live.forEach((x) => { x.follow = false })

/** The answer that is before their eyes, and not folded. */
export function current(): Live | null {
  const x = live.get(last.id), box = room()
  if (!x || x.s !== session.get() || x.d.shut || !box?.contains(x.api.root)) return null
  const r = x.api.root.getBoundingClientRect(), b = box.getBoundingClientRect()
  return r.bottom > b.top + 30 && r.top < b.bottom - 30 ? x : null
}

/** Some of them go away together with the explanation over which they stand, and can come back. */
export function takeAway(s: Session, list: ShotPlace[]): void {
  list.forEach((d) => drop(s, d))
  show()
}
export function putBack(s: Session, list: ShotPlace[]): void {
  list.forEach((d) => s.tree.gone.delete(d.id))
  s.tree.places = [...list, ...s.tree.places].sort((a, b) => a.at - b.at)
  show()
}
