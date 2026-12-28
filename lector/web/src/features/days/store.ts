import { connected, host, NAMES, providerFor } from '../../shared/api'
import { noticeLimit, spent } from '../../shared/api/usage'
import { go, place } from '../../shared/navigation'
import { settings, type Provider } from '../../shared/settings/settings'
import { createStore } from '../../shared/store'
import { textsNow } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { why } from '../../shared/texts/errors'
import { note } from '../../shared/ui/toast'
import { dateOf } from '../../shared/words'
import { dayPrompt } from './prompt'
import { cleaned, emptyMap, withLines } from './read'
import { DAYS } from './texts'
import type { DayMap, DayRow, DayView, Material, Talk } from './types'

/** A map that is being made. It goes on while somebody looks at another day or another page. */
export interface Job { day: string; map: DayMap; who: string; startedAt: number; on: 'read' | 'write'; stop: () => void }
export interface DaysState { rows: DayRow[]; left: number; got: boolean; on: string; day: DayView | null; face: 'map' | 'talks'; see: string; err: string; job: Job | null }

export const days = createStore<DaysState>({ rows: [], left: 0, got: false, on: '', day: null, face: 'map', see: '', err: '', job: null })
const patch = (some: Partial<DaysState>) => days.set((was) => ({ ...was, ...some }))
const patchRow = (day: string, some: Partial<DayRow>) => days.set((was) => ({ ...was, rows: was.rows.map((r) => (r.day === day ? { ...r, ...some } : r)) }))

export const mapNow = (s: DaysState): DayMap | null => (s.job?.day === s.on ? s.job.map : s.day?.day === s.on ? s.day.map : null)

/* ---- what comes from the server ---- */
const skipped = () => (['claude', 'cursor'] as const).filter((s) => !settings.get()[s]).join(',')
export async function get<T>(path: string): Promise<T> {
  const { local } = await connected()
  if (!local) throw new Error('no server')
  return local.get<T>(`${path}${path.includes('?') ? '&' : '?'}skip=${skipped()}`)
}

let run = 0
let writes = 0 // counts up when a map begins to be written, and when it is
let timer: ReturnType<typeof setTimeout> | undefined

async function open(): Promise<void> {
  const on = days.get().on, before = writes
  const got = await get<DayView>(`api/day?on=${on}`).catch(() => null)
  if (!got || days.get().on !== on) return
  /* it was asked for before a map was written or deleted: this answer would bring the old one back */
  if (writes !== before) return open()
  /* a card that was moved a moment ago is newer than the file */
  const map = moved?.day === on ? moved.map : got.map && cleaned(got.map)
  patch({ day: { ...got, map } })
}

async function load(mine: number): Promise<void> {
  const got = await get<{ days?: DayRow[]; left?: number }>('api/days').catch(() => null)
  if (mine !== run) return
  if (got) patch({ rows: got.days ?? [], left: got.left ?? 0, got: true })
  const { rows, on, left } = days.get()
  if (rows.some((r) => r.day === on)) await open()
  else if (rows[0]) go({ v: 'days', d: rows[0].day }, true)
  if (mine === run && (left || !got)) timer = setTimeout(() => void load(mine), got ? 500 : 3000)
}

/** Follows the days while their page is open; gives the way to stop. */
export function followDays(): () => void {
  const mine = ++run
  void load(mine)
  return () => { run++; clearTimeout(timer) }
}

export function showDay(day: string): void {
  if (!day || (days.get().on === day && days.get().day)) return
  patch({ on: day, day: null, see: '', err: '' })
  void open()
}

export const seeThought = (id: string): void => patch({ see: id })
export const showFace = (face: DaysState['face']): void => patch({ face })

/* ---- keeping a map ---- */
async function save(day: string, map: DayMap | null): Promise<void> {
  writes++
  try { await (await connected()).local?.post('api/day', { day, map }) } catch (e) { note(textsNow(DAYS).notSaved(why(e))) }
  writes++
}

let moved: { day: string; map: DayMap; timer: ReturnType<typeof setTimeout> } | null = null
function saveMoved(): void {
  if (!moved) return
  clearTimeout(moved.timer)
  void save(moved.day, moved.map)
  moved = null
}

/** Cards were put somewhere. Only what a hand has moved is written at once; the places of a map in the making go with it. */
export function placeCards(at: Record<string, { x: number; y: number }>, byHand: boolean): void {
  const s = days.get(), map = mapNow(s), making = s.job?.day === s.on
  if (!map || (!byHand && !making)) return
  const more = Object.fromEntries(Object.entries(at).filter(([id]) => id !== 'day').map(([id, p]): [string, [number, number]] => [id, [p.x, p.y]]))
  const next = { ...map, at: { ...map.at, ...more } }
  if (s.job && making) { patch({ job: { ...s.job, map: next } }); return }
  if (!s.day) return
  patch({ day: { ...s.day, map: next } })
  if (moved && moved.day !== s.on) saveMoved()
  if (moved) clearTimeout(moved.timer)
  moved = { day: s.on, map: next, timer: setTimeout(saveMoved, 700) }
}

function put(day: string, map: DayMap | null): void {
  const now = days.get().day
  if (now?.day === day) patch({ day: { ...now, map, news: 0 } })
  patchRow(day, { title: map?.title ?? '', gist: map?.gist ?? '', made: !!map })
}

export async function dropMap(): Promise<void> {
  const { on: day, day: view } = days.get(), was = view?.map
  if (!was) return
  if (moved?.day === day) { clearTimeout(moved.timer); moved = null }
  await save(day, null)
  patch({ see: '' })
  put(day, null)
  note(textsNow(DAYS).dropped, { run: () => void save(day, was).then(() => { put(day, was); note(textsNow(COMMON).restored) }) })
}

/* ---- making one ---- */
/** The program in which most was said that day. */
export function mostlyFrom(talks: Talk[]): string {
  const by = new Map<string, number>()
  for (const t of talks) by.set(t.source, (by.get(t.source) ?? 0) + (t.turns ?? 0))
  return [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'claude'
}
export function whoReads(talks: Talk[]): string {
  const ready = (p: Provider) => !!host.get()?.ready(p)
  return NAMES[providerFor(mostlyFrom(talks), settings.get().plan, ready)]
}

async function ask(day: string, src: string, signal: AbortSignal): Promise<DayMap> {
  const it = await connected(), lang = settings.get().lang
  const material = await get<Material>(`api/day/text?on=${day}`)
  if (!material.text) throw new Error(textsNow(DAYS).empty)
  const change = (f: (map: DayMap) => DayMap, on?: Job['on']) => days.set((was) =>
    (was.job && !signal.aborted ? { ...was, job: { ...was.job, map: f(was.job.map), on: on ?? was.job.on } } : was))
  change((map) => ({ ...map, talks: material.talks ?? [], out: material.out ?? 0 }))
  const prompt = dayPrompt(material, lang)
  let read = 0
  const take = (text: string, all: boolean) => {
    const lines = text.split('\n'), end = all ? lines.length : lines.length - 1 // the last one may still be growing
    if (end <= read) return
    const fresh = lines.slice(read, end)
    read = end
    change((map) => withLines(map, fresh, material.refs), 'write')
  }
  signal.throwIfAborted()
  const answer = await it.ask(prompt, { kind: 'whole', src, signal, onText: (text) => take(text, false) })
  signal.throwIfAborted()
  take(answer.text, true)
  const map = days.get().job!.map
  return { ...map, ...spent({ usage: map.usage, tokens: map.tokens }, answer, prompt) }
}

export async function makeMap(): Promise<void> {
  const { on: day, day: view, job } = days.get(), t = textsNow(DAYS)
  if (!day || job) return
  const talks = view?.talks ?? [], src = mostlyFrom(talks), who = whoReads(talks), stop = new AbortController()
  const by = who === NAMES.cursor ? 'cursor' : 'claude'
  const map = emptyMap({ title: dateOf(day), lang: settings.get().lang, made: '', by, out: 0 })
  patch({ err: '', face: 'map', see: '', job: { day, map, who, startedAt: Date.now(), on: 'read', stop: () => stop.abort() } })
  let made: DayMap | null = null, err = ''
  try {
    made = await ask(day, src, stop.signal)
    if (!made.thoughts.length) { made = null; err = t.noMap }
  } catch (e) {
    if (!stop.signal.aborted) { err = why(e); noticeLimit(e) }
  }
  if (made) {
    made = { ...made, made: new Date().toISOString() }
    put(day, made)
    await save(day, made)
  }
  patch({ job: null })
  if (stop.signal.aborted) return
  const at = place.get(), here = at?.v === 'days' && days.get().on === day
  if (here) patch({ err })
  else note(made ? t.ready(dateOf(day, { day: 'numeric', month: 'long' })) : err, made ? { label: textsNow(COMMON).show, run: () => { showFace('map'); go({ v: 'days', d: day }) } } : undefined)
}
