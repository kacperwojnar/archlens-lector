import { Deck } from 'lector:engine'
import { frKids, frWalk } from 'lector:fractal'
import { dgKept } from 'lector:texts'
import { mapKeep } from 'lector:codemap'
import { Stage } from '../../../shared/engines'
import { settings } from '../../../shared/settings/settings'
import { createStore } from '../../../shared/store'
import { short } from '../../../shared/words'
import { answerOf, type Turn } from '../../conversations'
import type { Session } from '../know'
import { saveTree, type Change, type TreeDoc } from '../tree'
import { scenesOf } from '../ways/scenes'
import { blockOf, worldOf } from './blocks'
import type { Block, CardStop, Deck as Cards, DeckCard, DeckNode, Depth, Job, Tell, World } from './types'

/* The explanations of a conversation that this page has opened or made. They change while they are written, so whoever shows one
   looks at `news`, which counts every change. */
export const news = createStore(0)
export const changed = (): void => news.set((n) => n + 1)
export const making = new Set<string>()
const jobs = new Map<string, Job[]>()
export const jobsOf = (n: DeckNode): Job[] => jobs.get(n.id) ?? []
export const setJobs = (n: DeckNode, list: Job[]): void => { jobs.set(n.id, list); changed() }

export const newId = (letter: string): string => letter + Math.random().toString(36).slice(2, 10)
export const isDeck = (n: DeckNode | null | undefined): n is DeckNode & { world: { stage: Cards } } => !!n?.world?.stage
export const isEach = (n: DeckNode | null | undefined): boolean => !!n?.world?.every
export const isFractal = (n: DeckNode | null | undefined): boolean => !!n?.world?.frac
/** A drawing on the map of the code, or that map itself. */
export const isMap = (n: DeckNode | null | undefined): boolean => n?.kind === 'map'
export const isPlace = (n: DeckNode | null | undefined): boolean => !!n?.world && !isMap(n) && !isDeck(n) && !isEach(n) && !isFractal(n)
/** What is asked about a story or a fractal is answered in the same way. */
export const sameWay = (n: DeckNode | null | undefined): { tell: Tell } | null => (isPlace(n) ? { tell: 'world' } : isFractal(n) ? { tell: 'fractal' } : null)
/** The way in which it is told, or in which it is being made. */
export const tellOf = (n: DeckNode): Tell => (n.world ? (isDeck(n) ? 'show' : isEach(n) ? 'all' : isFractal(n) ? 'fractal' : 'world') : n.tell ?? 'show')
export const cardsOf = (n: DeckNode): Cards => n.world!.stage!
export const isLesson = (n: DeckNode): boolean => (n.world?.stage?.lean ?? n.lean) === 'learn'

type Loose = Record<string, unknown>
const text = (x: unknown, n: number) => (typeof x === 'string' ? x.trim().slice(0, n) : '')
/* a run on one stage and a page of forms, as they were kept before there were cards, open as cards too */
function savedCards(s: Loose): DeckCard[] {
  const older = [...(Array.isArray(s.blocks) ? (s.blocks as object[]) : []), ...(Array.isArray(s.parts) && s.parts.length && Array.isArray(s.steps) && s.steps.length ? [{ ...s,
    a: 'how', block: 'run', h: runName(s) }] : [])]
  return (Array.isArray(s.cards) ? (s.cards as object[]) : older).slice(0, 60).map((c, i) => Deck.card(c, blockOf, 'mid', `c${i + 1}`)).filter((c): c is DeckCard => !!c)
}
/** A run that brought no headline is called after its cases. */
export function runName(x: Loose): string {
  const names = (Array.isArray(x.cases) ? (x.cases as Loose[]) : []).map((c) => text(c?.l, 80)).filter(Boolean)
  return names.join(' · ').replace(/^\p{Ll}/u, (c) => c.toUpperCase()) || 'A → B'
}
/** The picture that stands with the answer, with its name. */
export function keyOfStage(x: unknown): Block | null { const b = x && typeof x === 'object' ? blockOf(x) : null; return b && { ...b, h: text((x as Loose).h, 120) } }
export function stageOf(s: Loose): Cards {
  const cards = savedCards(s)
  return {
    ...s, lean: text(s.lean, 12), cards, base: cards[0]?.base ?? '', offer: Deck.offerOf(s.offer), came: Stage.cameOf(s.came), words: Stage.wordsOf(s.words), rule: text(s.rule,
      200), not: text(s.not, 260), hook: Deck.hook(s.hook), key: keyOfStage(s.key),
    map: undefined, src: undefined, seen: undefined, mem: undefined, ...dgKept(s),
    made: Array.isArray(s.made) ? s.made.map(String).slice(0, 6) : [],
  }
}

/** What was saved is read with the same care as what a model writes. */
export const openWorld = (w: World | null): World | null => (w ? worldOf(w.stage ? { ...w, stage: stageOf(w.stage) } : { ...w }) : null)

const opened = new WeakMap<Session, Map<string, DeckNode>>()
const mine = (s: Session) => opened.get(s) ?? opened.set(s, new Map()).get(s)!
/* another way of telling the same: `${own}*${tell}`. It is no thought of its own, so no list and no map shows it */
const drafts = new WeakMap<Session, Map<string, DeckNode>>()
const draftsOf = (s: Session) => drafts.get(s) ?? drafts.set(s, new Map()).get(s)!
export const draftOf = (s: Session, own: string, tell: Tell): DeckNode | undefined => draftsOf(s).get(`${own}*${tell}`)
export const putDraft = (s: Session, n: DeckNode): void => { draftsOf(s).set(n.id, n); changed() }
export const dropDraft = (s: Session, id: string): void => { draftsOf(s).delete(id); changed() }
/** Whose way it is: the explanation itself for all of them. */
export const homeOf = (id: string): string => id.split('*')[0]
export function nodeOf(s: Session, id: string | null): DeckNode | undefined {
  if (!id) return undefined
  if (id.includes('*')) return draftsOf(s).get(id)
  const was = mine(s).get(id), raw = s.tree.doc.nodes[id] as DeckNode | undefined
  if (was || !raw) return was
  const n = { ...raw, world: openWorld(raw.world) }
  if (n.world) mine(s).set(id, n)
  return n
}
export const addNode = (s: Session, n: DeckNode): void => { mine(s).set(n.id, n); changed() }
export const dropNode = (s: Session, id: string): void => { mine(s).delete(id); changed() }
export const allNodes = (s: Session): DeckNode[] => [...new Set([...Object.keys(s.tree.doc.nodes), ...mine(s).keys()])].flatMap((id) => nodeOf(s, id) ?? [])
export const turnOfNode = (s: Session, n: DeckNode): Turn | undefined => (n.turn ? s.turns.find((t) => t.id === n.turn) : undefined)
/** What it has grown from, the first one first. */
export function wayUp(s: Session, n: DeckNode): DeckNode[] {
  const up: DeckNode[] = []
  for (let p = nodeOf(s, n.parent); p && up.length < 12; p = nodeOf(s, p.parent)) up.unshift(p)
  return up
}

/* ---- the depth ---- */
const WAYS: Record<string, Depth> = { easy: 'easy', deep: 'deep' }
/** Where somebody has moved it, otherwise the one it was written for. */
export function depthOf(n: DeckNode | null): Depth {
  const st = n?.world?.stage, { depth, tell } = settings.get(), own = st?.at ?? st?.who
  return own ?? (Deck.DEPTHS.includes(depth as Depth) ? (depth as Depth) : WAYS[String(tell)] ?? 'mid')
}
export const faceOf = (n: DeckNode, c: DeckCard) => Deck.at(c, depthOf(n))
/** The place, its scenes, and the whole way at the end. The number is the name under which a saved explanation remembers a stop. */
function placeStops(n: DeckNode): CardStop[] {
  const many = scenesOf(n).length, stop = (k: CardStop['k'], i: number): CardStop => ({ k, id: String(i), j: 0 })
  const whole = !!n.world!.kick && many > 1 && !making.has(n.id)
  return [stop('cover', 0), ...Array.from({ length: many }, (_, i) => stop('scene', i + 1)), ...(whole ? [stop('end', many + 1)] : [])]
}
export const stopsOf = (n: DeckNode): CardStop[] => {
  if (isEach(n)) return [{ k: 'cover', id: '0', j: 0 }]
  if (isMap(n)) return scenesOf(n).map((_, i) => ({ k: 'scene', id: String(i), j: 0 }))
  if (n.world?.frac) return [{ k: 'cover', id: '0', j: 0 }, ...frWalk(n.world.frac.parts).map((x): CardStop => ({ k: 'part', id: x.at, j: 0 }))]
  if (isPlace(n)) return placeStops(n)
  if (!isDeck(n)) return []
  const st = cardsOf(n)
  return Deck.stops({ cards: st.cards, depth: depthOf(n), jobs: jobsOf(n), frames: (b: Block) => Stage.frames(b, b.steps),
    end: !making.has(n.id) && (st.cards.length > 0 || !!st.rule) })
}
/** What stands on its stages and maps: it joins explanations that nobody has joined yet. */
export const thingsIn = (n: DeckNode): string[] => cardsOf(n).cards.map((c) => c.lv[c.base]?.b).flatMap((b) => {
  const names = b?.block === 'run' || b?.block === 'map' ? (b.parts as { n: string }[]) : b?.block === 'terms' || b?.block === 'list' ? (b.items as { n: string }[]).slice(0,
    12) : []
  return names.map((x) => x.n)
})
/** The open card in words, and what the other ones are about: for a question about it. */
export function cardText(n: DeckNode, at: CardStop | undefined): string {
  if (n.world?.every) {
    const e = n.world.every, items = e.items.map((x, i) => `${i + 1}. ${x.n}${x.s ? ` (${x.s})` : ''}${x.does ? `: ${x.does}` : ''}`).join('\n')
    return `${n.world.kick} ${n.world.gist}\n${items}`.slice(0, 6000)
  }
  if (n.world?.frac) {
    const { parts } = n.world.frac, one = parts.find((x) => x.at === at?.id), inside = frKids(parts, one?.at ?? '').map((x) => `${x.at} ${x.n}: ${x.h}`).join('\n')
    return `${one ? `${one.at} ${one.n}: ${one.h}\n${one.say}` : `${n.world.kick} ${n.world.gist}`}${inside ? `\nIt is made of:\n${inside}` : ''}`.slice(0, 6000)
  }
  if (isPlace(n)) {
    const scene = at?.k === 'scene' ? scenesOf(n)[Number(at.id) - 1] : null
    return scene ? `${scene.title}\n${scene.lines.map((l) => l.t).join(' ')}\n${scene.points.join(' ')}` : `${n.world!.kick} ${n.world!.gist} ${n.world!.open ?? ''}`
  }
  if (!isDeck(n)) return ''
  const { cards, came, rule } = cardsOf(n),
    data = (x: unknown) => (x ? ` ${JSON.stringify(x, (k, v: unknown) => (k === 'fp' || k === 'raw' ? undefined : v)).slice(0, 2600)}` : ''), f = at?.c && faceOf(n, at.c)
  const said = f ? `${f.h}\n${f.say}${data(f.b)}` : `${n.world.kick} ${n.world.gist}${data(came.length ? { ledger: came } : null)}${rule ? ` ${rule}` : ''}`
  return said + (cards.length > 1 ? `\n\nThe explanation has these cards: ${cards.map((x, i) => `${i + 1}. ${faceOf(n, x).h}`).join(' ').slice(0, 1200)}` : '')
}

/* ---- keeping them ---- */
export const plainWorld = (w: World | null): World | null => w?.stage
  ? { ...w, stage: { ...w.stage, cards: w.stage.cards.filter((c) => !c.grows).map((c) => ({ ...c, grows: undefined, inking: undefined, nopic: undefined })) } } : w
const plain = (n: DeckNode): DeckNode => ({
  ...n, ...(n.d ? { d: mapKeep(n.d) } : {}), world: plainWorld(n.world), ...(n.alts?.show ? { alts: { ...n.alts, show: { ...n.alts.show,
    world: plainWorld(n.alts.show.world) } } } : {}),
})
/** Puts explanations into the tree: the node, its line in the list of all, and what it is about. */
const putNodes = (list: DeckNode[]): Change => (doc: TreeDoc) => {
  const row = (n: DeckNode) => [n.id, n.parent, short(n.title, 60), n.kind, typeof n.mark === 'string' ? n.mark : '', n.at || 0,
    n.world || n.d || n.lesson ? 1 : 0, ...(n.world?.kick ? [short(n.world.kick, 160)] : [])] as NonNullable<TreeDoc['shape']>[number]
  const rows = new Map(Object.values(doc.nodes).map((n) => [n.id, doc.shape?.find((r) => r[0] === n.id) ?? row(n as DeckNode)])), nodes = { ...doc.nodes }
  for (const n of list) { nodes[n.id] = plain(n); rows.set(n.id, row(n)) }
  const things = [...new Set([...(doc.things ?? []), ...list.filter(isDeck).flatMap(thingsIn)])].slice(0, 40)
  return { ...doc, nodes, nodeCount: Object.keys(nodes).length, shape: [...rows.values(), ...(doc.shape?.filter((r) => r[3] === 'shot') ?? [])], things,
    kick: doc.kick || short(list[0]?.world?.kick ?? '', 200) }
}
export const keepNodes = (s: Session, ...list: DeckNode[]): void => saveTree(s.tree, putNodes(list))
export const sizeOf = (t: Turn | undefined): number => (t ? answerOf(t).length : 0)
