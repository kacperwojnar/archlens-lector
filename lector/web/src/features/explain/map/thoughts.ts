import { Deck } from 'lector:engine'
import { frKids } from 'lector:fractal'
import { figureFor, Mind, Press, type Card, type Point, type ShotPlace, type Thought, type Thread } from '../../../shared/engines'
import { short } from '../../../shared/words'
import { cardsOf, isDeck, thingsIn } from '../cards/nodes'
import type { DeckNode } from '../cards/types'
import { nameOf } from './names'

/* Everything explained in one conversation as thoughts on a map: plain functions, no page. */

/** A short answer as a branch: the first one grows from its message, or from the explanation over which it stands, and what they went on
 *  to ask grows from it. Another look at the same thing (an example, simpler words) is a tab there and no branch. */
export interface Small {
  id: string; parent: string; small: true; d: ShotPlace; c: Card; title: string; kick: string; label: string; turn: string; mark: string; at: number
  /** what holds its mark and its place on the map */
  keep: ShotPlace | Card
}
export type Any = DeckNode | Small
export const isSmall = (n: Any): n is Small => 'small' in n

/** What the map is made from. */
export interface Grown {
  topic: string; goal: string; rootId: string
  nodes: DeckNode[]
  places: ShotPlace[]
  /** those that are being written */
  making: Set<string>
  /** what it has grown from was put right since */
  stale?: Set<string>
  /** the topics of a show of a whole field that nobody has opened yet */
  topics?: Map<string, string[]>
  /** the explanation that is open */
  here: string
}

export function smallOf({ places, nodes, rootId }: Pick<Grown, 'places' | 'nodes' | 'rootId'>): Small[] {
  const there = new Set(nodes.map((n) => n.id))
  return places.flatMap((d) => {
    const cards = d.cards.filter((c) => c?.h), one = cards.find((c) => !c.key.startsWith('q:')) ?? cards[0]
    if (!one) return []
    const id = `nr:${d.id}`, home = d.node && there.has(d.node) ? d.node : rootId
    const node = (c: Card, own: string, parent: string, keep: ShotPlace | Card, q: string): Small => ({
      id: own, parent, small: true, d, c, keep, title: !q ? c.h : q.length > 80 && c.got ? c.got : short(q, 90), kick: c.h, label: q, turn: parent === rootId ? d.turn : '',
      mark: keep.mark ?? '', at: Number(keep.at) || Number(d.at) || 0,
    })
    return [node(one, id, home, d, (one.q && one.q !== one.h ? one.q : d.q) || ''), ...cards.filter((c) => c !== one && c.key.startsWith('q:')).map((c) => node(c, `${id}:${c.key}`, id, c, c.q ?? ''))]
  })
}

type Loose = Record<string, unknown>
const list = (x: unknown) => (Array.isArray(x) ? (x as Loose[]) : [])
const cast = (n: DeckNode) => list(n.world?.cast)
/** The figures on the stages of its cards. */
const parts = (n: DeckNode) => cardsOf(n).cards.map((c) => c.lv[c.base]?.b).flatMap((b) => (b?.block === 'run' ? list(b.parts) : []))
const every = (n: DeckNode) => n.world?.every as { kind: string; items: { n: string }[] } | undefined
/** The parts of a fractal that can be seen from outside. */
const inside = (n: DeckNode) => frKids(n.world?.frac?.parts ?? [], '')
/** Whether there is something to open in it. */
export const isTold = (n: Any): boolean => isSmall(n) || !!(n.world || n.d || n.lesson)

export function figureOf(n: Any): string {
  if (isSmall(n)) return figureFor(n.title)
  const all = every(n)
  if (all) return Press.pick(`${all.kind} ${n.title}`, null, Press.hash(n.title))
  const some = isDeck(n) ? parts(n) : n.world?.frac ? list(inside(n)) : cast(n), one = some.find((x) => !/^(person|crowd|gateway|eye)$/.test(String(x.f))) ?? some[0]
  return one ? String(one.f) : Press.pick(n.title, null, Press.hash(n.id))
}
/** The picture of one scene of an imagined world. */
function sceneFigure(n: DeckNode, s: Loose): string {
  const who = cast(n)[(s.who as number[] | undefined)?.[0] ?? -1], title = String(s.title ?? '')
  return String(s.f || (s.spot && Press.named(String(s.spot))) || who?.f || Press.pick(`${title} ${((s.points as string[] | undefined) ?? []).join(' ')}`, null, Press.hash(title)))
}

/** The real things a thought is about: they join branches that nobody has joined yet. */
function thingsOf(n: Any): string[] {
  if (isSmall(n)) return [...`${n.c.h} ${n.c.say ?? ''}`.matchAll(/`([^`]{3,40})`/g)].map((m) => m[1])
  const places = [...(n.world?.frac?.parts.map((x) => x.c) ?? []), ...list(n.slides).map((s) => s.at), ...list((n.d as Loose | undefined)?.nodes).map((x) => x.label)]
  return [...cast(n).map((c) => c.r), ...(isDeck(n) ? thingsIn(n) : []), ...(every(n)?.items.map((x) => x.n) ?? []), ...places].filter(Boolean).map((s) => String(s).split(/[\\/]/).pop()!.replace(/^(the|a|an) /i, '').trim())
}

const firstSentence = (text: string) => (/\S[\s\S]*?(?:[.!?…]+["”»)]*(?=\s|$)|$)/.exec(text)?.[0] ?? text).trim()
export const nameOfTalk = (topic: string): string => short(firstSentence(topic) || topic, 80)

const stopsIn = (n: DeckNode): Thought['stops'] => (isDeck(n)
  ? cardsOf(n).cards.filter((c) => !c.re).map((c) => ({ t: Deck.at(c, c.base).h, f: Deck.ANGLES[c.a] }))
  : n.world?.frac ? inside(n).map((x) => ({ t: x.h, f: x.f })) : n.world ? list(n.slides).map((s) => ({ t: String(s.title ?? ''), f: sceneFigure(n, s) })) : [])

/** The thoughts with their threads, parents before children, and the questions nobody has followed yet. */
export function thoughtsOf(g: Grown, only: boolean): { nodes: Thought[]; links: Thread[]; on: string } {
  const root = g.nodes.find((n) => n.id === g.rootId)!, small = smallOf(g), by = new Map<string, Any>([...g.nodes, ...small].map((n) => [n.id, n]))
  const told = [...g.nodes, ...small].filter((n) => n !== root && (isTold(n) || g.making.has(n.id))).sort((a, b) => a.at - b.at), ids = new Set(told.map((n) => n.id))
  /* what was never told is left out, and its branches grow from what stands above it */
  const up = (n: Any): string => {
    let p = by.get(n.parent ?? '')
    for (let i = 0; p && p !== root && !ids.has(p.id) && i < 40; i++) p = by.get(p.parent ?? '')
    return p && ids.has(p.id) ? p.id : root.id
  }
  const card = (n: Any): Thought => {
    const top = n === root, topic = firstSentence(g.topic) || g.topic, w = isSmall(n) ? null : n.world, xy = (isSmall(n) ? n.keep.xy : n.xy) as number[] | undefined
    const kick = isSmall(n) ? n.kick : n.lesson ? String(n.kick ?? '') : w ? w.kick || w.gist : n.d ? String((n.d as Loose).summary ?? '') : top ? g.goal : ''
    return {
      id: n.id, when: top ? 0 : n.at, parent: top ? null : up(n), title: top ? w?.title || nameOfTalk(g.topic) : n.title, kick,
      fig: top && !w ? Press.fig(short(topic, 120)) : figureOf(n),
      note: nameOf.note(n, g.making.has(n.id), g.stale?.has(n.id) && !top), mark: String(n.mark ?? ''), gen: g.making.has(n.id), via: w?.links?.find((l) => l.to === n.parent)?.how ?? '', dim: only && !top && n.mark !== 'back',
      stops: isSmall(n) ? [] : stopsIn(n), xy: xy ? { x: xy[0], y: xy[1] } : null, near: isSmall(n) ? null : (n.near as Point | undefined) ?? null,
    }
  }
  const nodes = [card(root)], done = new Set([root.id])
  for (let left = told, before = -1; left.length && left.length !== before;) {
    before = left.length
    left = left.filter((n) => { if (!done.has(up(n))) return true; done.add(n.id); nodes.push(card(n)); return false })
  }
  Mind.own(nodes, (t) => {
    const n = by.get(t.id)
    if (!n || isSmall(n) || !n.world) return []
    const scenes = list(n.slides), aha = scenes.find((s) => s.aha)
    return [
      aha && sceneFigure(n, aha), ...scenes.map((s) => sceneFigure(n, s)), ...cast(n).map((c) => String(c.f)),
      ...inside(n).map((x) => x.f), ...(isDeck(n) ? parts(n).map((p) => String(p.f)) : []),
    ]
  })
  const joined = [...told, ...(root.world ? [root] : [])].flatMap((n): Thread[] => (isSmall(n) ? [] : [...(n.world?.links ?? []).map((l) => ({ a: l.to, b: n.id, how: l.how })), ...(n.joins ?? []).map((j) => ({ a: j, b: n.id, how: '' }))]))
    .filter((l) => done.has(l.a) && done.has(l.b) && by.get(l.b)?.parent !== l.a && l.a !== root.id && l.b !== root.id)
  const links = [...joined, ...Mind.shared(nodes, (t) => { const n = by.get(t.id); return n ? thingsOf(n) : [] }, joined, 6)]
  return { nodes: only ? nodes : [...nodes, ...questions(g, root, told)], links, on: g.here }
}

/** Open questions: most of them where the person stands now, one at the others. */
function questions(g: Grown, root: DeckNode, told: Any[]): Thought[] {
  const asked = new Set(g.nodes.map((n) => n.label))
  const all = [root, ...told].filter((n): n is DeckNode => !isSmall(n) && !!n.world && !g.making.has(n.id))
  const slip = (n: DeckNode, q: string): Thought => ({ id: `?${n.id}${q}`, parent: n.id, title: q, ghost: true, q })
  const far = all.filter((n) => g.topics?.has(n.id)).slice(-6)
    .flatMap((n) => g.topics!.get(n.id)!.filter((q) => !asked.has(q)).slice(0, n.id === g.here ? 6 : 3).map((q) => slip(n, q)))
  const near = all.filter((n) => !g.topics?.has(n.id)).sort((a, b) => Number(b.id === g.here) - Number(a.id === g.here) || b.at - a.at)
    .flatMap((n) => (n.world!.next ?? []).filter((q) => !asked.has(q)).slice(0, n.id === g.here ? 2 : 1).map((q) => slip(n, q))).slice(0, 6)
  return [...far, ...near]
}

