import { lineOf } from '../../shared/words'
import { PARTS } from './parts'
import type { DayLink, DayMap, DayThought, Ref } from './types'

/* What is taken from the answer of a model, and from a file on the disk, which may be older or changed by hand. A thought that
   names no message of the day is thrown away, and so is a conclusion that does not rest on two thoughts. */
const LINKS = 8

type Line = Record<string, unknown>
const text = (v: unknown, most: number): string => (typeof v === 'string' ? v.trim().slice(0, most) : '')
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const ids = (v: unknown): string[] => [...new Set(list(v).map((s) => String(s).replace(/[[\]\s]/g, '')))]

export const emptyMap = (more: Partial<DayMap> = {}): DayMap => ({ title: '', gist: '', thoughts: [], links: [], next: [], at: {}, talks: [], ...more })

function thought(map: DayMap, x: Line, refs: Record<string, Ref>): DayThought | null {
  const part = PARTS.find((p) => p.id === x.in), id = text(x.id, 12), h = text(x.h, 90)
  if (!part || !/^\w+$/.test(id) || !h || map.thoughts.some((t) => t.id === id)) return null
  const mine = { id, in: part.id, k: part.kinds.includes(String(x.k)) ? String(x.k) : part.kinds[0], h, say: text(x.say, 340) }
  if (part.id === 'sum') {
    const of = ids(x.of).filter((i) => map.thoughts.some((t) => t.id === i && t.in !== 'sum')).slice(0, 4)
    return of.length < 2 ? null : { ...mine, of }
  }
  const from = ids(x.from).filter((r) => Object.hasOwn(refs, r)).slice(0, 3).map((r) => refs[r])
  return from.length ? { ...mine, from } : null
}

function link(map: DayMap, x: Line): DayLink | null {
  const has = (id: unknown) => map.thoughts.some((t) => t.id === id), how = text(x.how, 60), { a, b } = x as { a: string; b: string }
  const twice = map.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))
  return has(a) && has(b) && a !== b && how && !twice && map.links.length < LINKS ? { a, b, how } : null
}

/** The map with one more line of an answer; the same map when the line says nothing that can be kept. */
export function withLine(map: DayMap, x: Line | null, refs: Record<string, Ref>): DayMap {
  if (!x) return map
  if (text(x.gist, 240) && !x.in) return { ...map, gist: text(x.gist, 240), title: text(x.title, 70) || map.title }
  if (Array.isArray(x.next)) return { ...map, next: x.next.map((q) => text(q, 120)).filter(Boolean).slice(0, 3) }
  if (x.a && x.b && !x.in) {
    const more = link(map, x)
    return more ? { ...map, links: [...map.links, more] } : map
  }
  const more = thought(map, x, refs)
  return more ? { ...map, thoughts: [...map.thoughts, more] } : map
}

export const withLines = (map: DayMap, lines: string[], refs: Record<string, Ref>): DayMap =>
  lines.reduce((now, line) => withLine(now, lineOf(line), refs), map)

/** A map from the disk, checked by the same rules. */
export function cleaned(kept: DayMap): DayMap {
  const at = kept.at && typeof kept.at === 'object' ? kept.at : {}, refs: Record<string, Ref> = {}
  let map: DayMap = { ...kept, title: text(kept.title, 70), gist: text(kept.gist, 240), thoughts: [], links: [], next: [], at, talks: list(kept.talks) as DayMap['talks'] }
  const all = (list(kept.thoughts) as (DayThought | null)[]).filter((t): t is DayThought => !!t)
  for (const t of [...all.filter((x) => x.in !== 'sum'), ...all.filter((x) => x.in === 'sum')]) {
    const from = (list(t.from) as (Ref | null)[]).filter((r): r is Ref => !!r && !!r.source && !!r.chat)
      .map((r, i) => { refs[`${t.id}.${i}`] = r; return `${t.id}.${i}` })
    map = withLine(map, { ...t, from }, refs)
  }
  for (const l of list(kept.links) as Line[]) map = withLine(map, l, refs)
  return withLine(map, { next: list(kept.next) }, refs)
}
