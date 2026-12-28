import { connected } from '../../shared/api'
import type { Local } from '../../shared/api/types'
import { keep, kept } from '../../shared/settings/storage'
import { createStore } from '../../shared/store'
import { textsNow } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { note } from '../../shared/ui/toast'
import { short } from '../../shared/words'
import { growing, job, sentLesson } from '../../features/lessons'
import { NEW } from './texts'

/* What was sent here from elsewhere and waits: threads of other chats (/tolearn, in the database of the artifact), and packs from the map of archlens (the outbox of the server
   on this computer). What was sent a moment ago begins by itself, unless something else is being written. */
export interface Waiting { id: string; title: string; material: string; focus: string; lang: 'pl' | 'en'; at: string; status: string; /** its name in the outbox */ pack?: string }
export const inbox = createStore<Waiting[]>([])
const FRESH = 10 * 60_000, FIRST = 15 * 60_000, MOST = 60_000 // letters

const S = (x: unknown, n: number) => (typeof x === 'string' ? x : '').slice(0, n)
const age = (x: Waiting) => Date.now() - Date.parse(x.at)
const begun = new Set<string>()

async function move(what: 'take' | 'back', id: string): Promise<{ pack?: { material: string } } | null> {
  const { local } = await connected()
  return local?.post<{ pack?: { material: string } }>(`api/packs/${what}`, { id }).catch(() => null) ?? null
}
export async function start(x: Waiting): Promise<void> {
  if (x.pack && !x.material) {
    const got = await move('take', x.pack)
    if (!got?.pack) { note(textsNow(NEW).taken); return }
    x = { ...x, material: S(got.pack.material, MOST) }
  }
  begun.add(x.id)
  inbox.set((was) => was.filter((y) => y.id !== x.id))
  void (await connected()).inbox?.mark(x.id, 'started').catch(() => {})
  sentLesson({ ...x, pack: !!x.pack })
}
export async function remove(x: Waiting): Promise<void> {
  const t = textsNow(NEW), { inbox: there } = await connected()
  if (x.pack) {
    const id = x.pack
    if (await move('take', id)) note(t.removed(short(x.title, 50)), { run: () => void move('back', id) })
    return
  }
  try {
    const doc = await there?.remove(x.id)
    inbox.set((was) => was.filter((y) => y.id !== x.id))
    note(t.removed(short(x.title, 50)), doc ? { run: () => void there!.put(x.id, doc).then(() => { inbox.set((was) => [x,
      ...was.filter((y) => y.id !== x.id)]); note(textsNow(COMMON).restored) }) } : undefined)
  } catch { note(t.notRemoved) }
}
/** A lesson that was stopped before its first slide waits again. */
function giveBack(): void {
  let was = job.get()
  job.subscribe(() => {
    const now = job.get(), old = was
    was = now
    if (now || !old?.inbox || !old.stop.signal.aborted || old.keep) return
    begun.delete(old.inbox)
    if (old.inbox.startsWith('archlens-')) void move('back', old.inbox.slice(9))
    void connected().then((it) => it.inbox?.mark(old.inbox!, 'new').catch(() => {}))
  })
}

/* ---- on claude.ai ---- */
const read = (d: { id: string; [more: string]: unknown }): Waiting | null => (typeof d.material === 'string' && d.material.trim()
  ? { id: d.id, title: S(d.title, 120) || 'Code from chat', material: S(d.material, MOST), focus: S(d.focus, 300), lang: d.lang === 'pl' ? 'pl' : 'en', at: S(d.createdAt, 40),
    status: S(d.status, 20) || 'new' } : null)
async function fromChats(): Promise<void> {
  let first = true
  const known = new Set<string>()
  ;(await connected()).inbox?.watch((docs, stale) => {
    const list = docs.map(read).filter((x) => !!x).filter((x) => !begun.has(x.id)), busy = growing.size > 0
    inbox.set(list.filter((x) => x.status === 'new'))
    if (stale && first) return
    /* the newest one begins when Lector opens; later whatever comes, right away */
    const it = first ? [list.at(0)].find((x) => x && x.status === 'new' && age(x) >= 0 && age(x) < FIRST) : list.find((x) => !known.has(x.id) && x.status === 'new' && age(x) < FRESH)
    first = false
    list.forEach((x) => known.add(x.id))
    if (it && !busy) void start(it)
  })
}

/* ---- packs of archlens. The page that somebody looked at last listens, also from the background; a browser keeps only a few connections to one server, so the others wait ---- */
interface Pack { id: string; title?: string; focus?: string; lang?: string; createdAt: string }
let live: EventSource | null = null, mine = false, waits: AbortController | null = null
const seen = new Set(kept<string[]>('packs', []))
function packsCame(list: Pack[]): void {
  const t = textsNow(NEW), all = list.map((p): Waiting => ({ id: `archlens-${p.id}`, pack: p.id, title: S(p.title, 120) || t.fromTheMap, focus: S(p.focus, 300),
    lang: p.lang === 'pl' ? 'pl' : 'en', at: p.createdAt, status: 'new', material: '' }))
  const fresh = all.find((x) => !seen.has(x.id) && !begun.has(x.id) && age(x) < FRESH)
  all.forEach((x) => seen.add(x.id))
  keep('packs', [...seen].slice(-60))
  inbox.set(all)
  if (!fresh) return
  if (growing.size) note(t.sent(short(fresh.title, 60)), { label: t.startNow, run: () => void start(fresh) }); else void start(fresh)
}
function listen(local: Local): void {
  if (live) return
  const it = live = local.events('api/packs/live')
  it.addEventListener('packs', (e) => { if (live === it) packsCame((JSON.parse((e as MessageEvent<string>).data) as { packs?: Pack[] }).packs ?? []) })
  it.onerror = () => { if (live !== it || it.readyState !== EventSource.CLOSED) return; live = null; setTimeout(() => { if (mine) listen(local) }, 3000) }
}
function hold(local: Local, steal: boolean): void {
  const locks = (navigator as { locks?: LockManager }).locks
  if (!locks) { mine = true; listen(local); return }
  if (steal && mine) return
  waits?.abort()
  const wait = waits = steal ? null : new AbortController()
  let got = false
  locks.request('lector-packs', steal ? { steal: true } : { signal: wait!.signal },
    () => { got = mine = true; listen(local); return new Promise<void>(() => { /* as long as this page is the one */ }) })
    .catch(() => { if (!got) return; mine = false; live?.close(); live = null; hold(local, false) })
}
export async function followInbox(): Promise<void> {
  const { local } = await connected()
  giveBack()
  void fromChats()
  if (!local) return
  hold(local, !document.hidden)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) hold(local, true) })
}
