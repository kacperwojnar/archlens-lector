import { connected } from './api'
import type { TreeFile } from './api/types'
import { kept, keep, keyOf } from './settings/storage'
import { createStore } from './store'

/* Everything that was explained lies in trees. With a server each is a file in ~/.lector/trees, and this browser holds a copy of the newest; on claude.ai they are in the
   database of the artifact. `talks` are the trees of conversations, `trees` the lessons that stand alone. */
export type Shelf = 'talks' | 'trees'
export interface Doc extends TreeFile { updatedAt?: string; topic?: unknown; rootId?: unknown; chat?: unknown; shape?: unknown; from?: unknown }
const MOST: Record<Shelf, number> = { talks: 40, trees: 10 }

const list = (shelf: Shelf) => kept<Doc[]>(shelf, []).filter((t) => t && typeof t === 'object')
const here = () => [...list('talks'), ...list('trees')]
export const age = (doc: { updatedAt?: unknown } | null | undefined): string => String(doc?.updatedAt ?? '')

/* What has changed and is not in its file yet: this browser keeps it at once, so whoever reloads the page right after a click finds it done. Each tree has a mark
   that is new with every change. What an earlier page has left behind is sent when this one begins. */
let filed = false
type Marks = Record<string, number>
const unsent = () => kept<Marks>('unsent', {}), left = { ...unsent() }
/** The copy keeps the age of the state that was changed, so that whatever another page has written since then counts more. */
export function keepSoon(shelf: Shelf, doc: Doc): void {
  if (!filed) return
  keepHere(shelf, doc)
  keep('unsent', { ...unsent(), [doc.id]: Math.random() })
}
function sentNow(id: string, mark: number | undefined): void {
  const marks = unsent()
  if (mark !== undefined && marks[id] === mark) keep('unsent', Object.fromEntries(Object.entries(marks).filter(([x]) => x !== id)))
}

/** The file on this computer, or the copy in this browser when that one is newer. */
export async function newest<T extends object = Doc>(id: string): Promise<T | undefined> {
  const { local, trees } = await connected()
  if (trees) return (await trees.load(id)) as T | undefined
  filed = true
  const near = here().find((t) => t.id === id)
  const far = await local?.get<{ tree: Doc | null }>(`api/tree?id=${encodeURIComponent(id)}`).then((r) => r.tree, () => null)
  return (far && (!near || age(far) > age(near)) ? far : near) as T | undefined
}

/** Counts what has been written or deleted here: whoever shows a list of trees reads it again. */
export const treeNews = createStore(0)
const tell = () => treeNews.set((n) => n + 1)

/* the oldest go first when the browser has no room */
function keepHere(shelf: Shelf, doc: Doc): void {
  const all = [doc, ...list(shelf).filter((t) => t.id !== doc.id)].slice(0, MOST[shelf])
  for (let n = all.length; n > 0; n = Math.floor(n * 0.7)) {
    keep(shelf, all.slice(0, n))
    if (localStorage.getItem(keyOf(shelf))?.includes(age(doc))) return
  }
}
export async function writeTree(shelf: Shelf, doc: Doc): Promise<void> {
  const { local, trees } = await connected()
  if (trees) { await trees.save(doc); tell(); return }
  const mark = unsent()[doc.id]
  keepHere(shelf, doc)
  try { await local?.post('api/tree', { id: doc.id, tree: doc }); sentNow(doc.id, mark) } finally { tell() }
}
export async function dropTree(id: string): Promise<void> {
  const { local, trees } = await connected()
  if (trees) { await trees.remove(id); tell(); return }
  for (const shelf of ['talks', 'trees'] as const) keep(shelf, list(shelf).filter((t) => t.id !== id))
  await local?.post('api/tree', { id, tree: null })
  tell()
}

/* The server keeps what was deleted, so that a copy in another browser does not come back. What only this browser holds goes there once */
interface Served { trees: Doc[]; gone?: Record<string, string> }
let sent = false
export async function allTrees(): Promise<Doc[]> {
  const { local, trees } = await connected()
  if (trees) return (await trees.list().catch(() => [])) as Doc[]
  const served = await local?.get<Served>('api/trees').catch(() => null), gone = served?.gone ?? {}, mine = here().filter((t) => !(gone[t.id] && age(t) <= gone[t.id]))
  const at = new Map((served?.trees ?? []).map((t) => [t.id, t]))
  const marks = unsent(), newer = mine.filter((t) => !at.has(t.id) || age(at.get(t.id)) < age(t) || (marks[t.id] !== undefined && age(at.get(t.id)) === age(t)))
  if (served && !sent) {
    sent = true
    void (async () => {
      for (const t of newer) if (t.nodes) {
        const tree = left[t.id] === undefined ? t : { ...t, updatedAt: new Date().toISOString() }
        await local?.post('api/tree', { id: t.id, tree }).then(() => sentNow(t.id, left[t.id]), () => null)
      }
    })()
  }
  for (const t of newer) at.set(t.id, t)
  return [...at.values()].sort((a, b) => age(b).localeCompare(age(a)))
}
