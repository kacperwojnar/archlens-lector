import { connected } from '../../shared/api'
import { keep, kept } from '../../shared/settings/storage'
import type { Saved } from './types'

/* The maps lie in the database of the artifact (`projects`), or in this browser when there is none. The code itself is always in this
   browser alone, in a store whose name and form never change. */
let opened: Promise<IDBDatabase> | null = null
const store = () => (opened ??= new Promise<IDBDatabase>((done, failed) => {
  const ask = indexedDB.open('lector', 1)
  ask.onupgradeneeded = () => ask.result.createObjectStore('files')
  ask.onsuccess = () => done(ask.result)
  ask.onerror = () => failed(ask.error)
}))
async function inStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await store()
  return new Promise((done, failed) => { const t = db.transaction('files', mode), got = run(t.objectStore('files')); t.oncomplete = () => done(got.result); t.onerror = () => failed(t.error) })
}
export const codeOf = async (id: string): Promise<Map<string, string> | null> => {
  const got = await inStore<unknown>('readonly', (s) => s.get(id) as IDBRequest<unknown>).catch(() => null)
  return Array.isArray(got) ? new Map(got as [string, string][]) : null
}
export const keepCode = (id: string, files: Map<string, string>): Promise<unknown> => inStore('readwrite', (s) => s.put([...files], id)).catch(() => null)
export const dropCode = (id: string): Promise<unknown> => inStore('readwrite', (s) => s.delete(id)).catch(() => null)

const MOST = 8
const here = (): Saved[] => { const list = kept<unknown>('projects', []); return Array.isArray(list) ? (list as Saved[]).filter((x) => x?.id && x.name) : [] }
export async function savedProjects(): Promise<Saved[]> {
  const { projects } = await connected()
  return projects ? ((await projects.list().catch(() => [])) as Saved[]) : here()
}
export async function keepProject(p: Saved): Promise<void> {
  const { projects } = await connected(), { id, ...doc } = p
  if (projects) await projects.save(id, doc)
  else keep('projects', [p, ...here().filter((x) => x.id !== id)].slice(0, MOST))
}
export async function dropProject(id: string): Promise<void> {
  const { projects } = await connected()
  if (projects) await projects.remove(id)
  else keep('projects', here().filter((x) => x.id !== id))
}
