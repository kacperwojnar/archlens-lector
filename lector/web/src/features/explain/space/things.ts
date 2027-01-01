import { Deck } from 'lector:engine'
import { dw } from 'lector:forms'
import { frKids, type Part } from 'lector:fractal'
import { Press } from '../../../shared/engines'
import { textsNow } from '../../../shared/texts'
import { short } from '../../../shared/words'
import { sentences } from '../cards/blocks'
import { cardsOf, faceOf, homeOf, isDeck, isEach, isFractal, isMap } from '../cards/nodes'
import type { DeckNode } from '../cards/types'
import { figureOf, isSmall, isTold, nameOfTalk, smallOf, type Any, type Grown } from '../map/thoughts'
import { scenesOf, spotFigure } from '../ways/scenes'
import { SPACE } from './texts'

/* Everything that was explained in one conversation as one fractal: the conversation holds its explanations, an explanation its parts, a part what it is
   made of, and a question lies in what it was asked about. All of them have the same shape, whichever way they were told in. Plain functions, no page. */

export type Kind = 'talk' | 'told' | 'part' | 'near' | 'some'
export interface Thing {
  /** where it lies: "2.1" is the first thing inside the second one; '' is the conversation */
  at: string
  /** what it is called, its sentence, and what stands behind that */
  n: string; h: string; say: string[]; f: string
  kind: Kind
  /** the explanation or short answer it belongs to, and the stop in there; '' is the explanation itself */
  node: string; stop: string
  by: string; same: string; todo: string; c: string; end: string
  /** it is being written */
  gen: boolean
  /** a part of a fractal: it can be gone into further than what is written */
  part?: Part
}
interface Nest extends Omit<Thing, 'at'> { kids: Nest[] }

export const keyOf = (x: Pick<Thing, 'node' | 'stop'>): string => `${x.node}|${x.stop}`
export const up = (at: string): string => at.split('.').slice(0, -1).join('.')
export const depth = (at: string): number => (at ? at.split('.').length : 0)
export const last = (at: string): number => Number(at.split('.').at(-1))
/** a lies in b, or is b */
export const isIn = (a: string, b: string): boolean => a === b || !b || a.startsWith(`${b}.`)
/** What lies directly in it. Every view asks this many times for one picture, so it is kept. */
const known = new WeakMap<Thing[], Map<string, Thing[]>>()
export function kidsOf(things: Thing[], at: string): Thing[] {
  let all = known.get(things)
  if (!all) {
    all = new Map()
    for (const x of things) if (x.at) all.set(up(x.at), [...(all.get(up(x.at)) ?? []), x])
    known.set(things, all)
  }
  return all.get(at) ?? []
}
export const thingAt = (things: Thing[], at: string): Thing => things.find((x) => x.at === at) ?? things[0]

const EMPTY = { by: '', same: '', todo: '', c: '', end: '', gen: false, kids: [] as Nest[] }
/** What was written with signs of its own is read as plain sentences here; code and drawings stay on the page of the explanation. */
const plain = (text: string): string[] => sentences(text.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/^\s*(?:[-*]|\d+\.|#+)\s+/gm, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim())
/** The headline is not said a second time. */
const behind = (h: string, text: string): string[] => plain(text).filter((x) => x !== h)

/** What several parts of the same kind are called: the beginning of their sentence, up to its first mark. */
const named = (h: string): string => { const first = h.split(/[:;–—]|, /)[0].trim(); return short(first.length > 1 && first.length < 30 ? first : h, 30) }
function partsOf(n: DeckNode): Nest[] {
  const { id } = n, one = (some: Partial<Nest> & Pick<Nest, 'n' | 'h' | 'f' | 'stop'>): Nest => ({ ...EMPTY, kind: 'part', node: homeOf(id), say: [], ...some })
  if (isFractal(n)) {
    const { parts } = n.world!.frac!
    const inside = (at: string): Nest[] => frKids(parts, at).map((x) => one({ n: x.n, h: x.h, f: x.f, stop: x.at, say: behind(x.h, x.say), by: x.by, same: x.same, c: x.c,
      end: x.end, part: x, kids: inside(x.at) }))
    return inside('')
  }
  if (isDeck(n)) {
    const cards = cardsOf(n).cards.filter((c) => !c.re && !c.grows), often = (a: string) => cards.filter((c) => c.a === a).length > 1
    return cards.map((c) => {
      const f = faceOf(n, c), say = String(f.say ?? ''), many = often(c.a)
      return one({ n: String(c.own || (many ? named(f.h) : dw(c.a))), h: f.h, f: many ? Press.fig(`${f.h} ${say}`) : Deck.ANGLES[c.a], stop: c.id, say: behind(f.h, say) })
    })
  }
  if (isEach(n)) return n.world!.every!.items.map((x, i) => one({ n: x.n, h: x.does || x.n, f: x.f || Press.pick(x.n, null, Press.hash(x.n)), stop: `e${i}`, say: x.owns ? behind('', x.owns) : [] }))
  return scenesOf(n).map((x, i) => one({ n: x.spot || `${i + 1}`, h: x.title, f: spotFigure(n, x), stop: String(isMap(n) ? i : i + 1), say: x.lines.map((l) => l.t), by: x.by }))
}
/** A picture that none of its parts has, or two things that lie in each other would look like one. */
function ownFigure(f: string, words: string, parts: Nest[]): string {
  const not = parts.map((x) => x.f)
  return not.includes(f) ? Press.fig(words, { not }) : f
}
function nest(g: Grown, n: Any, kids: Nest[]): Nest {
  const f = figureOf(n)
  if (isSmall(n)) return { ...EMPTY, kind: 'near', n: n.title, h: n.kick, say: behind(n.kick, n.c.say ?? ''), f, node: n.id, stop: '', kids }
  const w = n.world, h = w?.kick || w?.gist || String(n.kick ?? '') || n.title, parts = partsOf(n)
  return { ...EMPTY, kind: 'told', n: n.title, h, say: w && w.gist !== h ? behind(h, w.gist) : [], f: ownFigure(f, `${n.title} ${h}`, parts), node: homeOf(n.id), stop: '', todo: w?.todo ?? '', same: w?.frac?.rule ?? '', gen: g.making.has(n.id), kids: [...parts, ...kids] }
}

/** More than this many beside each other cannot be told apart, so they are put together first. */
const MANY = 8
function bundled(kids: Nest[]): Nest[] {
  const all = kids.map((x) => ({ ...x, kids: bundled(x.kids) })), many = Math.ceil(all.length / MANY), t = textsNow(SPACE)
  if (many < 2) return all
  return bundled(Array.from({ length: many }, (_, i): Nest => {
    const a = Math.round((i * all.length) / many), b = Math.round(((i + 1) * all.length) / many), some = all.slice(a, b)
    return { ...EMPTY, kind: 'some', n: t.some(a + 1, b), h: some.map((x) => short(x.n, 40)).join(' · '), say: [], f: some[0].f, node: some[0].node, stop: `${some[0].stop}+${i}`,
      gen: some.some((x) => x.gen), kids: some }
  }))
}
const flat = ({ kids, ...x }: Nest, at = ''): Thing[] => [{ ...x, at }, ...kids.flatMap((k, i) => flat(k, `${at && `${at}.`}${i + 1}`))]

/** All of it, a thing before what lies in it. draft: another way of telling, that is being made: it stands in the place of its own.
 *  typed: there is no conversation around it, only a topic, so its explanation is the outermost thing. */
export function thingsOf(g: Grown, draft?: DeckNode, typed = false): Thing[] {
  const nodes = g.nodes.map((n) => (draft?.of === n.id ? draft : n)), by = new Map<string, Any>(g.nodes.map((n) => [n.id, n])), small = smallOf(g)
  small.forEach((n) => by.set(n.id, n))
  const root = nodes.find((n) => homeOf(n.id) === g.rootId)!, told = [...nodes, ...small].filter((n) => n !== root && (isTold(n) || g.making.has(n.id))).sort((a, b) => a.at - b.at)
  const ids = new Set(told.map((n) => homeOf(n.id)))
  const above = (n: Any): string => {
    let p = by.get(n.parent ?? '')
    for (let i = 0; p && !ids.has(p.id) && p.id !== g.rootId && i < 40; i++) p = by.get(p.parent ?? '')
    return p && ids.has(p.id) ? p.id : g.rootId
  }
  const under = new Map<string, Any[]>()
  for (const n of told) under.set(above(n), [...(under.get(above(n)) ?? []), n])
  /* from the conversation inwards; what only hangs together with itself is left out */
  const seen = new Set<string>()
  const grow = (id: string): Nest[] => (under.get(id) ?? []).flatMap((n) => {
    const own = homeOf(n.id)
    if (seen.has(own)) return []
    seen.add(own)
    return nest(g, n, grow(own))
  })
  const kids = grow(g.rootId)
  if (typed && kids.length === 1 && !root.world) return flat({ ...kids[0], kids: bundled(kids[0].kids) })
  const topic = nameOfTalk(g.topic), t = textsNow(SPACE), own = root.world ? nest(g, root, []) : null, h = own?.h ?? (g.goal || topic)
  return flat({ ...(own ?? { ...EMPTY, f: Press.fig(short(topic, 120)), node: g.rootId, stop: '', say: [] }), kind: 'talk', n: t.talk, h, say: own?.say ?? (g.goal && g.goal !== topic ? [topic] : []), kids: bundled([...(own?.kids ?? []), ...kids]) })
}
