import { connected, type AskOptions } from '../../shared/api'
import { spent } from '../../shared/api/usage'
import { go, place } from '../../shared/navigation'
import { settings } from '../../shared/settings/settings'
import { createStore } from '../../shared/store'
import { textsNow } from '../../shared/texts'
import { why } from '../../shared/texts/errors'
import { note } from '../../shared/ui/toast'
import { hasVoice, readLines } from '../../shared/voice'
import { short } from '../../shared/words'
import { atlasFrom, foundIn, mapPrompt, objectIn, savedAtlas, wherePrompt, type Found } from './ask'
import { indexFiles, outlineText } from './code'
import { readFolder, type Dropped } from './folder'
import { codeOf, dropCode, dropProject, keepCode, keepProject, savedProjects } from './keep'
import { PROJECTS } from './texts'
import type { Place, Project, Saved } from './types'

/* The projects: which one is open, which file of it, and the maps that are being made. A map goes on being made while the page is closed. */
interface State {
  list: Saved[]
  got: boolean
  open: Project | null
  file: Place | null
  /** the projects whose map is being made, and how much of each is written */
  making: Record<string, number>
}
export const projects = createStore<State>({ list: [], got: false, open: null, file: null, making: {} })
const set = (next: Partial<State>) => projects.set((s) => ({ ...s, ...next }))
const LONGEST = 45_000

function opened(saved: Saved, files: Map<string, string> | null): Project {
  const { defs, out, entries } = indexFiles(files ?? new Map())
  const now = files
    ? { paths: [...files.keys()], fileCount: files.size, lines: out.reduce((a, f) => a + f.lines, 0) }
    : { paths: Array.isArray(saved.paths) ? saved.paths : [], lines: Number(saved.lines) || 0 }
  return { saved: { ...saved, ...now, atlas: savedAtlas(saved.atlas) }, files, defs, entries, outline: files ? outlineText(out, LONGEST) : '' }
}
const forFile = ({ saved }: Project): Saved => ({ ...saved, updatedAt: new Date().toISOString(), paths: saved.paths.slice(0, 3000) })
async function keepOne(p: Project): Promise<void> {
  try { await keepProject(forFile(p)) } catch { note(textsNow(PROJECTS).notSaved) }
  set({ list: await savedProjects() })
}
export async function ask(prompt: string, kind: AskOptions['kind'], onText?: (text: string) => void): Promise<string> {
  const got = await (await connected()).ask(prompt, { kind, onText })
  spent({}, got, prompt)
  return got.text
}

let wanted = ''
/** Opens the project of the address; '' is the list. */
export async function show(id: string): Promise<void> {
  wanted = id
  if (projects.get().open?.saved.id === id) return
  set({ open: null, file: null })
  const list = await savedProjects(), saved = list.find((x) => x.id === id), files = saved ? await codeOf(id) : null
  if (wanted !== id || projects.get().open?.saved.id === id) { set({ list, got: true }); return }
  set({ list, got: true, open: saved ? opened(saved, files) : null })
  if (saved && !files) note(textsNow(PROJECTS).noCode)
}
const goTo = (id: string) => go({ v: 'atlas', ...(id ? { d: id } : {}) })

export async function add(items: Dropped[]): Promise<void> {
  const t = textsNow(PROJECTS)
  if (!items.length) { note(t.emptyFolder); return }
  const { name, files, skipped } = await readFolder(items)
  if (!files.size) { note(t.noFiles); return }
  /* an exact map from archlens is kept; the folder brings the code that it speaks of */
  const now = projects.get().open?.saved, list = await savedProjects(), again = now && !projects.get().open?.files && now.name === name ? now : undefined
  const was = list.find((x) => x.name === name && x.source === 'archlens') ?? again
  const id = was?.id ?? `p-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${Date.now().toString(36)}`
  const p = opened(was ?? { id, name, updatedAt: '', fileCount: 0, lines: 0, paths: [], atlas: null, source: '', changes: null }, files)
  await keepCode(id, files)
  wanted = id
  set({ open: p, file: null })
  goTo(id)
  await keepOne(p)
  note(`${t.added(files.size, skipped)} ${!p.saved.atlas ? t.mapComes : was?.source === 'archlens' ? t.exactStays : ''}`.trim())
  if (!p.saved.atlas) await makeMap(p)
}

export async function makeMap(p: Project): Promise<void> {
  const { id } = p.saved, t = textsNow(PROJECTS)
  if (!p.files) { note(t.addAgain); return }
  if (projects.get().making[id] != null) return
  const written = (n: number) => set({ making: { ...projects.get().making, [id]: n } })
  written(0)
  try {
    const o = objectIn(await ask(mapPrompt(p.outline, settings.get().lang), 'each', (text) => written(Math.round(text.length / 4))))
    if (!o) throw new Error(t.noAnswer)
    const next: Project = { ...p, saved: { ...p.saved, atlas: atlasFrom(o) } }
    if (gone.has(id)) return
    if (projects.get().open?.saved.id === id) set({ open: next })
    await keepOne(next)
    if (place.get()?.v !== 'atlas' || place.get()?.d !== id) note(t.mapReady + p.saved.name, { label: t.open, run: () => goTo(id) })
  } catch (e) { note(t.noMap(why(e))) } finally {
    set({ making: Object.fromEntries(Object.entries(projects.get().making).filter(([x]) => x !== id)) })
  }
}

const gone = new Set<string>()
export async function remove(x: Saved): Promise<void> {
  const t = textsNow(PROJECTS), files = await codeOf(x.id)
  try { await dropProject(x.id) } catch { note(t.notDeleted); return }
  gone.add(x.id)
  await dropCode(x.id)
  set({ list: await savedProjects() })
  note(t.deleted(short(x.name, 50)), { run: () => void (async () => {
    gone.delete(x.id)
    await keepProject(x)
    if (files) await keepCode(x.id, files)
    set({ list: await savedProjects() })
  })() })
}

/* ---- inside the open one ---- */
export function openFile(path: string, line = 1): void {
  if (projects.get().open?.files?.has(path)) set({ file: { path, line } })
  else note(textsNow(PROJECTS).addToOpen)
}
export const closeFile = (): void => set({ file: null })
/** Where a name is defined, other than at the place where it was clicked. */
export function openName(name: string): void {
  const { open, file } = projects.get(), all = open?.defs.get(name)
  if (!all) return
  const at = all.find((x) => !(x.path === file?.path && x.line === file.line)) ?? all[0]
  openFile(at.path, at.line)
}
export async function where(p: Project, q: string): Promise<Found> {
  const { lang, sound } = settings.get(), o = objectIn(await ask(wherePrompt(q, p.outline, lang), 'ask'))
  if (!o) throw new Error(textsNow(PROJECTS).noAnswer)
  const found = foundIn(o)
  if (sound && hasVoice(lang)) void readLines([found.answer], lang, () => {})
  return found
}
