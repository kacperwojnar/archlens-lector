import { mapFigs } from 'lector:codemap'
import { short } from '../../../shared/words'
import { worldOf } from '../cards/blocks'
import type { DeckNode } from '../cards/types'
import { sceneFrom, type Scene } from '../ways/scenes'
import { amend, drawingOf, lookOf } from './look'
import type { Drawing } from './types'

/** A drawing becomes something that can be told: each of its steps is a scene. */
export function take(n: DeckNode, d: Drawing, draft: boolean): void {
  const figures = mapFigs(d)
  n.d = d
  n.slides = (d.steps ?? []).flatMap((x, i) => sceneFrom({ h: String(x.h || ''), say: String(x.say ?? ''), r: x.r, by: x.by, aha: x.aha, v: x.v, f: figures[i] }) ?? [])
  if (d.title) { n.title = short(d.title, 60); n.named = 1 }
  n.world = worldOf({ title: d.title, gist: d.summary || d.title, kick: d.kick, pull: d.pull, next: d.next })
  amend(n, { draft })
}
/** What gives the answer away lies face down, on the map and in the text, until the story gets there. */
export const isDown = (n: DeckNode, s: Scene | undefined): boolean => {
  const look = lookOf(n)
  return !!s?.aha && !look.torn && !look.draft && !!drawingOf(n)?.nodes.some((x) => x.cover) && s.lines.length > 1
}
