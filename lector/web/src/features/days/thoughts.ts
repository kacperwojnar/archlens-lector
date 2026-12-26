import { figureFor, Mind, Press, type Thought, type Thread } from '../../shared/engines'
import { textsNow } from '../../shared/texts'
import { dateOf } from '../../shared/words'
import { PARTS } from './parts'
import { DAYS, kindOf } from './texts'
import { sameTalk, type DayMap, type Ref } from './types'

/** What a thought is tied to by a thread, on either end. */
export const tiedTo = (map: DayMap, id: string): string[] => map.links.flatMap((l) => (l.a === id ? [l.b] : l.b === id ? [l.a] : []))
const projectOf = (map: DayMap, r: Ref) => map.talks.find((t) => sameTalk(t, r))?.project ?? ''

/** The map of a day as mind.js draws it. see: the thought somebody stands at. */
export function thoughtsOf(map: DayMap, day: string, see: string, busy: boolean): { nodes: Thought[]; links: Thread[]; on: string } {
  const t = textsNow(DAYS), at = map.at, spot = (id: string) => (at[id] ? { x: at[id][0], y: at[id][1] } : null)
  const nodes: Thought[] = [{ id: 'day', parent: null, title: map.title || dateOf(day), kick: map.gist || dateOf(day), fig: Press.named(map.title) || 'beacon', xy: { x: 0, y: 0 } }]
  for (const p of PARTS) {
    const some = busy || map.thoughts.some((x) => x.in === p.id)
    nodes.push({ id: `in:${p.id}`, parent: 'day', hub: true, title: t[p.id], kick: some ? t[`about_${p.id}`] : t[`no_${p.id}`], fig: p.figure, xy: spot(`in:${p.id}`) ?? { x: p.x, y: p.y }, stops: [] })
  }
  for (const x of map.thoughts) {
    const projects = [...new Set((x.from ?? []).map((r) => projectOf(map, r)).filter(Boolean))]
    const when = x.from ? Math.max(...x.from.map((r) => Date.parse(r.at) || 0)) : 9e15 // conclusions come last
    const note = [kindOf(t, x.k), projects.slice(0, 2).join(', ')].filter(Boolean).join(' · ')
    nodes.push({ id: x.id, parent: `in:${x.in}`, title: x.h, kick: x.say, fig: figureFor(x.h), note, when, words: projects.join(' '), xy: spot(x.id), stops: [] })
  }
  Mind.own(nodes, (n) => (n.hub || n.parent == null ? [n.fig]
    : [Press.named(n.kick ?? ''), Press.pick(n.kick ?? '', null, Press.hash(n.id + n.title)), Press.pick(n.title, null, Press.hash(n.kick ?? ''))]))
  map.next.forEach((q, i) => nodes.push({ id: `?${i}`, parent: 'in:open', title: q, ghost: true, q }))

  /* a conclusion shows what it rests on only when somebody stands at it; all of its threads at once would be a net */
  const me = map.thoughts.find((x) => x.id === see), links: Thread[] = map.links.map((l) => ({ ...l }))
  if (me) {
    const near = new Set([me.id, ...(me.of ?? []), ...tiedTo(map, me.id)])
    for (const a of me.of ?? []) links.push({ a, b: me.id, how: '' })
    for (const n of nodes) n.dim = !n.hub && n.parent != null && !near.has(n.id) // the rest steps back
  }
  return { nodes, links, on: see || 'day' }
}
