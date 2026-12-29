import { Deck, type Stop } from 'lector:engine'
import { createStore } from '../../../shared/store'
import { stopsOf } from '../cards/nodes'
import { goTo, here, nodeNow } from '../cards/player'
import type { DeckNode } from '../cards/types'

/** Only the headlines, the pictures and the code: all of it at a glance. */
export const skim = createStore(false)
/** The step that somebody has picked, by a click, a key or the voice: `${card}|${step}`. A drawing shows that step, otherwise all of it. */
export const picked = createStore('')

export const spotName = (id: string, j: number): string => `${id}|${j}`
export function pick(id: string, j: number): void {
  const n = nodeNow(), i = n ? Deck.find(stopsOf(n) as Stop[], { id, j }) : -1
  if (i < 0) return
  picked.set(spotName(id, j))
  goTo(i)
}
/** The card at which somebody is, for what is asked or changed there. */
export function cardNow(n: DeckNode) {
  const p = here(), s = p && stopsOf(n).at(p.i)
  return s?.k === 'card' && !s.c?.grows ? s.c : undefined
}
