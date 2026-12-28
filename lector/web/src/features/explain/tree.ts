import { connected } from '../../shared/api'
import type { Spent } from '../../shared/api/usage'
import { Shot, type Note, type ShotPlace } from '../../shared/engines'
import { keep, kept, keyOf as storageKey } from '../../shared/settings/storage'
import { settings } from '../../shared/settings/settings'
import { textsNow } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { why } from '../../shared/texts/errors'
import { note } from '../../shared/ui/toast'
import { short } from '../../shared/words'
import { putHead, treeIdOf, type Chat } from '../conversations'
import { EXPLAIN } from './texts'

/* What was explained in a conversation is a tree: one file for each in ~/.lector/trees, and a copy of the newest ones in this browser.
   This page writes the short answers, the cards it has made and what was understood. All the rest (worlds, slides, maps) belongs to the
   old page, so it is carried along untouched. */
type Row = [string, string | null, string, string, string, number, number]
export interface TreeDoc extends Spent {
  id: string
  topic: string
  rootId: string
  nodes: Record<string, { id: string; [more: string]: unknown }>
  shots?: ShotPlace[]
  shape?: Row[]
  things?: string[]
  kick?: string
  note?: Note
  goal?: string
  now?: string
  todo?: string
  seen?: number
  updatedAt?: string
  [more: string]: unknown
}
/** places: the answers of this page, alive. gone: those that the person took away. waits: what has changed since it was written last. */
export interface Tree { doc: TreeDoc; places: ShotPlace[]; gone: Set<string>; waits: Change[]; queued: boolean }
export type Change = (doc: TreeDoc) => TreeDoc

export const MOST = 16 // places in one conversation

/** The trunk of a tree in which nothing is explained yet. */
export function trunk(title: string): TreeDoc['nodes'][string] {
  return {
    id: `c${Math.random().toString(36).slice(2, 10)}`, parent: null, title, named: 0, label: '', frag: '', guess: '', explained: 0, kind: 'root', from: -1, at: Date.now(), turn: '', size: 0,
    upto: -1, uptoSize: 0, since: -1, mark: '', lang: '', world: null, slides: [],
  }
}
function fresh(chat: Chat, id: string): TreeDoc {
  const title = chat.title || textsNow(COMMON).untitled, node = trunk(title), root = node.id
  return {
    id, topic: title, lang: settings.get().lang, source: '', mode: 'chat', focus: '', projectId: '', plan: null, rootId: root, tokens: 0, nodeCount: 1,
    dues: [], mastery: [0, 0], chat: { source: chat.source, id: chat.id, project: chat.project ?? '' }, place: '', cast: [], nodes: { [root]: node },
  }
}

const isPlace = (x: unknown): x is ShotPlace => !!x && typeof x === 'object' && Array.isArray((x as ShotPlace).cards)
/* how a place was when it was read: one that nobody has touched is written back to the letter */
const asRead = new WeakMap<ShotPlace, { raw: ShotPlace; text: string }>()
/** The short answers under the messages and over the cards. */
function opened(doc: TreeDoc): ShotPlace[] {
  return (doc.shots ?? []).filter((x) => isPlace(x) && (!x.node || !!doc.nodes[x.node])).flatMap((x) => {
    const d = Shot.tidy(x, {})
    if (!d?.turn) return []
    const place: ShotPlace = { ...d, node: typeof x.node === 'string' ? x.node : '', whole: x.whole === true, ask: x.ask === true, size: Number(x.size) || 0, end: Number(x.end) || 0, shut: true }
    asRead.set(place, { raw: x, text: JSON.stringify(place) })
    return [place]
  })
}

/** What goes into the file: the live places in the place of what was read, and everything else as it was. */
export function written(tree: Tree): TreeDoc {
  const { doc } = tree, before = new Map((doc.shots ?? []).filter(isPlace).map((x) => [x.id, x])), live = new Map(tree.places.map((d) => [d.id, d]))
  const said = tree.places.filter((d) => d.cards.length).map((d): ShotPlace => {
    const first = asRead.get(d)
    if (first?.text === JSON.stringify(d)) return first.raw
    const was = before.get(d.id)
    /* a card may hold a tool that only the old page can draw; it is not lost because this page has read the card */
    const cards = Shot.few(d.cards, d.now, Shot.MOST).map((c) => {
      const old = was?.cards.find((x) => x && x.key === c.key && x.h === c.h)
      return old?.tool && !c.tool ? { ...c, tool: old.tool } : c
    })
    return { ...d, cards }
  })
  const others = (doc.shots ?? []).filter((x) => isPlace(x) && !live.has(x.id) && !tree.gone.has(x.id))
  const shots = [...others, ...said].sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-MOST), rows = shots.flatMap((d) => rowsOf(d, doc))
  const things = [...new Set([...(doc.things ?? []), ...said.flatMap((d) => d.cards.flatMap(namesIn))])].slice(0, 40)
  const kick = doc.kick || short(said[0]?.cards[0]?.h || doc.goal || '', 200), root: Row = [doc.rootId, null, short(doc.topic, 60), 'root', '', 0, 0]
  return { ...doc, shots, shape: [...(doc.shape?.filter((r) => r[3] !== 'shot') ?? [root]), ...rows], things, kick, updatedAt: new Date().toISOString() }
}

const namesIn = (c: ShotPlace['cards'][number]) => [...`${c.h} ${c.say ?? ''}`.matchAll(/`([^`]{3,40})`/g)].map((m) => m[1])
/** The answers as branches of the tree: the first one grows from its message, and what was asked on grows from it. */
function rowsOf(d: ShotPlace, doc: TreeDoc): Row[] {
  const cards = d.cards.filter((c) => c?.h), one = cards.find((c) => !c.key.startsWith('q:')) ?? cards[0]
  if (!one) return []
  const id = `nr:${d.id}`, title = (h: string, q?: string, got?: string) => short(q ? (q.length > 80 && got ? got : short(q, 90)) : h, 60)
  const home = d.node && doc.nodes[d.node] ? d.node : doc.rootId, asked = one.q && one.q !== one.h ? one.q : d.q
  const row = (c: typeof one, key: string, parent: string, mark?: string, at?: number): Row => [key, parent, title(c.h, c === one ? asked : c.q, c.got), 'shot', mark ?? '', at || d.at || 0, 1]
  return [row(one, id, home, d.mark, d.at), ...cards.filter((c) => c !== one && c.key.startsWith('q:')).map((c) => row(c, `${id}:${c.key}`, id, c.mark, c.at))]
}

/* ---- where they are kept ---- */
const inBrowser = (id: string) => [...kept<TreeDoc[]>('talks', []), ...kept<TreeDoc[]>('trees', [])].find((t) => t?.id === id)

const age = (doc: TreeDoc | null | undefined) => String(doc?.updatedAt ?? '')
/** The file on this computer, or the copy in this browser when that one is newer. */
async function newest(id: string): Promise<TreeDoc | undefined> {
  const near = inBrowser(id), { local } = await connected()
  const far = await local?.get<{ tree: TreeDoc | null }>(`api/tree?id=${encodeURIComponent(id)}`).then((r) => r.tree, () => null)
  return far && (!near || age(far) > age(near)) ? far : near
}

export async function loadTree(chat: Chat): Promise<Tree> {
  const id = treeIdOf(chat), { trees } = await connected()
  const doc = trees ? ((await trees.load(id)) as TreeDoc | undefined) : await newest(id)
  const good = doc?.nodes && doc.rootId ? doc : fresh(chat, id)
  return { doc: good, places: opened(good), gone: new Set(), waits: [], queued: false }
}

/* the oldest go first when the browser has no room */
function keepInBrowser(doc: TreeDoc): void {
  const all = [doc, ...kept<TreeDoc[]>('talks', []).filter((t) => t && t.id !== doc.id)].slice(0, 40)
  for (let n = all.length; n > 0; n = Math.floor(n * 0.7)) {
    keep('talks', all.slice(0, n))
    if (localStorage.getItem(storageKey('talks'))?.includes(doc.updatedAt ?? '')) return
  }
}

let line: Promise<void> = Promise.resolve()
/** Writes one after another, so that an older state never lands over a newer one. When the old page, or another tab, has written
 *  meanwhile, what has changed here is put onto that, and nothing of theirs is lost. */
export function saveTree(tree: Tree, change?: Change): void {
  if (change) { tree.doc = change(tree.doc); tree.waits.push(change) }
  if (tree.queued) return
  tree.queued = true
  line = line.then(async () => {
    try {
      const { local, trees } = await connected(), theirs = trees ? undefined : await newest(tree.doc.id)
      tree.queued = false
      const waits = tree.waits.splice(0)
      if (theirs?.nodes && theirs.rootId && age(theirs) > age(tree.doc)) tree.doc = waits.reduce((doc, one) => one(doc), theirs)
      const doc = JSON.parse(JSON.stringify(tree.doc = written(tree))) as TreeDoc
      putHead(doc)
      if (trees) { await trees.save(doc); return }
      keepInBrowser(doc)
      await local?.post('api/tree', { id: doc.id, tree: doc })
    } catch (e) { note(textsNow(EXPLAIN).notSaved(why(e))) }
  })
}
/** Resolves when all of it is written. */
export const saved = (): Promise<void> => line
