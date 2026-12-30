import { settings } from '../../../shared/settings/settings'
import { look } from '../../../shared/settings/look'
import { createStore } from '../../../shared/store'
import { hear } from './hear'
import type { Archlens, MapInfo } from './types'

/* The page of archlens inside this one. It stays open while its repository is the one on show; another range of changes is loaded into it. */
interface Frame { key: string; src: string }
export const frame = createStore<Frame | null>(null)
let scope = '', ready: Promise<Archlens | null> | null = null, open: (it: Archlens | null) => void = () => {}

/** The map lies on the same address as this page, so archlens reads its look, and whether the program is light or dark, from the same browser. */
function lend(): void {
  try {
    localStorage.setItem('archlens.look', look.get())
    localStorage.setItem('archlens.lookPicked', '1')
    localStorage.setItem('archlens.program', String(settings.get().theme))
  } catch { /* it opens in its own look */ }
}
export function openFrame(info: MapInfo): Promise<Archlens | null> {
  const wanted = JSON.stringify(info.scope)
  if (!ready || frame.get()?.key !== info.key) {
    lend()
    ready = new Promise((done) => { open = done })
    frame.set({ key: info.key, src: `map/${info.key}/?embed=1&lang=${settings.get().lang}#${new URLSearchParams(info.scope)}` })
  } else if (scope !== wanted) {
    ready = ready.then(async (it) => { if (it) { await it.load(info.scope); await it.laid } return it })
  }
  scope = wanted
  return ready
}
/** The page has come into its frame. */
export async function loaded(e: HTMLIFrameElement): Promise<void> {
  const it = (e.contentWindow as (Window & { Archlens?: Archlens }) | null)?.Archlens, done = open
  if (!it) { done(null); return }
  hear(it.board)
  await it.ready
  await it.laid
  done(it)
}
export const mapPage = (): Promise<Archlens | null> => ready ?? Promise.resolve(null)
export function dropFrame(): void { ready = null; scope = ''; frame.set(null) }
/** The look or the language has been changed while the map is open. */
export async function dress(): Promise<void> {
  lend()
  const it = await mapPage()
  it?.look(look.get())
  it?.program?.(settings.get().theme)
  it?.board.setLang?.(settings.get().lang)
}
