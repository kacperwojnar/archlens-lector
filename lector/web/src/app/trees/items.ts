import { fold } from '../../shared/words'
import type { SavedProject } from '../../features/projects'
import { hits, shelfOf, type Names, type Row } from './rows'

/* The Library as a list: one line for everything that can be opened. Plain functions, no page. */
export type Kind = 'told' | 'short' | 'lesson' | 'map' | 'folder'
export interface Item {
  key: string; kind: Kind; title: string
  /** what it was asked in: the topic of the conversation, or where a lesson came from; empty when it says no more than the title */
  about: string
  /** its answer in one sentence; empty when it was not written down */
  said: string
  /** the project, or what stands for it */
  from: string
  at: number; mark: string
  /** the tree in which it lies and its place there; a folder has none */
  row?: Row; node: string; folder?: string
}
export type By = 'title' | 'from' | 'kind' | 'at'
export interface Order { by: By; down: boolean }

const S = (x: unknown): string => (typeof x === 'string' ? x : '')
const KINDS: Record<string, Kind | undefined> = { shot: 'short', map: 'map' }
export function itemsOf(rows: Row[], projects: SavedProject[], names: Names): Item[] {
  const same = (a: string, b: string) => fold(a).slice(0, 50) === fold(b).slice(0, 50)
  const ofTalk = (x: Row): Item[] => x.shape.filter((n, i) => (n.length > 6 ? n[6] : i > 0) && n[3] !== 'slides').map((n) => {
    const whole = n[0] === x.rootId, title = (whole ? x.topic : n[2]) || names.untitled
    return { key: `${x.id}|${n[0]}`, kind: KINDS[n[3]] ?? 'told', title, about: whole || same(title, x.topic) ? '' : x.topic, said: S(n[7]) || (whole ? x.kick : ''), from: shelfOf(x.chat!, names),
      at: n[5] || Date.parse(x.at) || 0, mark: n[4], row: x, node: n[0] }
  })
  return [
    ...rows.flatMap((x): Item[] => (x.chat ? ofTalk(x) : [{ key: x.id, kind: 'lesson', title: x.topic || names.untitled, about: x.from?.title && !same(x.from.title, x.topic) ? x.from.title : '', said: '',
      from: x.from ? shelfOf({ source: x.from.src, project: '' }, names) : names.lessons, at: Date.parse(x.at) || 0, mark: '', row: x, node: '' }])),
    ...projects.map((p): Item => ({ key: p.id, kind: 'folder', title: p.atlas?.title || p.name, about: '', said: '', from: p.name, at: 0, mark: '', node: '', folder: p.id })),
  ]
}

export interface Wanted { only: Kind | 'all' | 'back'; from: string; words: string[]; order: Order }
/** What is asked for, in the order that is asked for. */
export function picked(items: Item[], { only, from, words, order: { by, down } }: Wanted, kindName: (k: Kind) => string): Item[] {
  const text = (x: Item) => (by === 'kind' ? kindName(x.kind) : by === 'from' ? x.from : x.title), sign = down ? -1 : 1
  return items.filter((x) => (only === 'all' || (only === 'back' ? x.mark === 'back' : x.kind === only || (only === 'map' && x.kind === 'folder'))) && (!from || x.from === from)
    && hits(words, x.title, x.about, x.said, x.from))
    .sort((a, b) => (by === 'at' ? sign * (a.at - b.at) : sign * text(a).localeCompare(text(b)) || b.at - a.at))
}
