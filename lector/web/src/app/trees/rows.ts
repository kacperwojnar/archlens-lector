import { figureFor, Mind, Press, type Point, type Thought, type Thread } from '../../shared/engines'
import { keep, kept } from '../../shared/settings/storage'
import type { From } from '../../shared/lesson/types'
import type { Doc } from '../../shared/trees'
import { short } from '../../shared/words'
import { spotOf, treeIdOf, type Chat } from '../../features/conversations'
import { fold } from '../../shared/words'

/* Everything that was explained, from what is written beside each tree: the trees of conversations, and lessons that stand alone. */
/** id, parent, title, kind, mark, when, whether anything was explained there, and its answer in one sentence (older ones have none) */
export type Shape = [string, string | null, string, string, string, number, number, string?]
export interface Row {
  id: string; topic: string; rootId: string; at: string; shape: Shape[]; told: number; dues: number[]; kick: string
  things: string[]; mode: string; hasCode: boolean; from: From | null; patterns: string[]
  /** the conversation that it belongs to; null: a lesson */
  chat: { source: string; id: string; project: string } | null
}
const S = (x: unknown): string => (x == null ? '' : String(x)), list = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
export function rowOf(d: Doc): Row {
  const shape = list(d.shape).filter((x): x is Shape => Array.isArray(x)), chat = d.chat as Record<string, unknown> | null | undefined,
    plan = d.plan as { patterns?: unknown } | null | undefined
  /* older ones count all but the root */
  const told = shape.length && shape[0].length > 6 ? shape.filter((x) => x[6]).length : Math.max(1, (shape.length || Number(d.nodeCount) || 1) - 1)
  return {
    id: d.id, topic: S(d.topic), rootId: S(d.rootId) || 'root', at: S(d.updatedAt), shape, told, dues: list(d.dues).map(Number), kick: S(d.kick), things: list(d.things).map(S),
      mode: S(d.mode), hasCode: !!d.source,
    from: (d.from as From | undefined) ?? null, patterns: list(plan?.patterns).filter((x): x is string => typeof x === 'string').slice(0, 12),
      chat: chat ? { source: S(chat.source), id: S(chat.id), project: S(chat.project) } : null,
  }
}
export const marked = (x: Row): Shape[] => x.shape.filter((n) => n[4] === 'back')
export const dueOf = (rows: Row[]): number => rows.reduce((a, x) => a + x.dues.filter((d) => d <= Date.now()).length, 0)
export type Sort = 'trace' | 'inbox' | 'diff' | 'code' | 'topic'
export const sortOf = (x: Row): Sort => (x.topic.startsWith('Trace: ') ? 'trace' : x.id.startsWith('inbox-') ? 'inbox' : x.mode === 'diff' ? 'diff' : x.mode || x.hasCode ? 'code' : 'topic')

/** The words that are looked for, and whether all of them are somewhere in these texts, also in another form. */
export const wordsOf = (q: string): string[] => fold(q).split(/\s+/).filter(Boolean)
export const hits = (words: string[], ...texts: string[]): boolean => words.every((w) => texts.some((s) => !!spotOf(w, fold(s))))

/* ---- shelves: one for each project ---- */
export interface Shelf { name: string; told: Row[]; rest: Chat[]; at: string }
export interface Names { pasted: string; none: string; lessons: string; untitled: string }
export const shelfOf = (c: { source: string; project?: string; link?: string },
  t: Names): string => (c.source === 'paste' ? t.pasted : c.project || (c.link ? 'claude.ai' : t.none))
export function shelvesOf(told: Row[], rest: Chat[], links: Map<string, string>, t: Names): Shelf[] {
  const by = new Map<string, Shelf>(), on = (name: string, at: string) => {
    const s = by.get(name) ?? by.set(name, { name, told: [], rest: [], at: '' }).get(name)!
    if (at > s.at) s.at = at
    return s
  }
  told.forEach((x) => on(shelfOf({ ...x.chat!, link: links.get(x.id) }, t), x.at).told.push(x))
  rest.forEach((c) => on(shelfOf(c, t), c.updated ?? '').rest.push(c))
  return [...by.values()].sort((a, b) => b.at.localeCompare(a.at))
}
/** Conversations in which nothing was explained yet. They stand here as well: an old one has to be found whether it was explained or not. */
export function untold(chats: Chat[], rows: Row[]): Chat[] {
  const told = new Set(rows.filter((x) => x.chat && x.told).map((x) => x.id))
  return chats.filter((c) => !told.has(treeIdOf(c))).sort((a, b) => (b.updated ?? '').localeCompare(a.updated ?? ''))
}

/* ---- all of it on one map: the projects are countries, a topic keeps its place from then on, and dots show where the same thing came back in another one ---- */
export interface Spot extends Thought { row?: Row; talk?: Chat; /** the shelf with the others */ more?: string }
export interface Says {
  all: string; allAbout: string; told: (n: number) => string; talks: (n: number) => string; more: (n: number) => string; moreAbout: string
  back: (n: number) => string; day: (at: string) => string
}
const PLACES = 'mindAll', KEPT = 400
const born = (x: Row) => Math.min(...x.shape.map((n) => n[5]).filter(Boolean), Date.parse(x.at) || 9e15)
const sentence = (s: string) => /^[\s\S]*?[.!?…](?=\s|$)/.exec(s)?.[0] ?? s

export function mapOf(rows: Row[], rest: Chat[], words: string[], t: Names, says: Says): { nodes: Spot[]; links: Thread[]; on: string } {
  const told = rows.filter((x) => x.told).sort((a, b) => born(a) - born(b)), alone = told.filter((x) => !x.chat), shelves = shelvesOf(told.filter((x) => x.chat), rest, new Map(),
    t)
  const nodes: Spot[] = [{ id: '*', parent: null, title: says.all, kick: says.allAbout, fig: 'galaxy', stops: [] }], at = kept<Record<string, [number, number]>>(PLACES, {})
  if (alone.length) shelves.push({ name: t.lessons, told: alone, rest: [], at: '' })
  /* the more projects, the fewer conversations of each: a map that cannot be read shows nothing */
  const few = shelves.length > 8 ? 2 : shelves.length > 4 ? 3 : 5, late = new Set(shelves.slice(0, 14).map((s) => s.name))
  for (const s of shelves.sort((a, b) => a.name.localeCompare(b.name))) { // a country keeps its colour, whoever wrote last
    const id = `p:${s.name}`, found = s.rest.filter((c) => !words.length || hits(words, c.title ?? '', s.name)), show = !late.has(s.name) && !words.length ? [] : found.slice(0,
      words.length ? 10 : few), more = found.length - show.length
    const kick = [s.told.length ? says.told(s.told.reduce((a, x) => a + x.told, 0)) : '',
      s.rest.length ? says.talks(s.told.length + s.rest.length) : ''].filter(Boolean).join(' · ')
    nodes.push({ id, parent: '*', title: s.name, kick, fig: Press.named(s.name) || 'folder', hub: true, stops: [] })
    for (const x of s.told) {
      const parts = x.shape.filter((n) => n[6] && n[0] !== x.rootId), back = marked(x).length
      nodes.push({
        id: x.id, parent: id, title: short(sentence(x.topic), 70), kick: x.kick, fig: (parts[0] && Press.named(parts[0][2])) || figureFor(x.topic),
          note: back ? says.back(back) : says.day(x.at), mark: back ? 'back' : '',
        dim: words.length > 0 && !hits(words, x.topic, s.name, x.kick, ...x.shape.map((n) => n[2])), when: born(x), stops: parts.map((n) => ({ t: n[2], f: figureFor(n[2]) })),
          row: x,
      })
    }
    for (const c of show) nodes.push({ id: treeIdOf(c), parent: id, title: short(sentence(c.title || t.untitled), 70), kick: '', fig: figureFor(c.title || s.name),
      note: says.day(c.updated ?? ''), when: Date.parse(c.updated ?? '') || 0, stops: [], talk: c })
    if (more > 0) nodes.push({ id: `m:${s.name}`, parent: id, title: says.more(more), kick: says.moreAbout, fig: 'folder', hub: true, stops: [], more: s.name })
  }
  Mind.own(nodes, (n) => (n.hub ? [n.fig] : (n.stops ?? []).map((s) => s.f)))
  for (const n of nodes) if (Object.hasOwn(at, n.id)) n.xy = { x: at[n.id][0], y: at[n.id][1] }
  return { nodes, links: Mind.shared(nodes, (n) => (n as Spot).row?.things ?? [], [], 14), on: '' }
}
/** Conversations come and go with the days, so their places are not kept. */
export function lay(at: Record<string, Point>, nodes: Spot[]): void {
  const stays = Object.entries(at).filter(([id]) => { const n = nodes.find((x) => x.id === id); return !n?.talk && !n?.more }).map(([id, p]): [string, [number, number]] => [id,
    [p.x, p.y]])
  keep(PLACES, Object.fromEntries(Object.entries({ ...kept<Record<string, [number, number]>>(PLACES, {}), ...Object.fromEntries(stays) }).slice(-KEPT)))
}
