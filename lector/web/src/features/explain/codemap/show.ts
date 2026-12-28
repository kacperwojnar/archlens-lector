import { settings } from '../../../shared/settings/settings'
import { createStore } from '../../../shared/store'
import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import { projectOf } from '../facts'
import type { Session } from '../know'
import { session, whenRead } from '../session'
import { changed, making, nodeOf } from '../cards/nodes'
import { here, openNode } from '../cards/player'
import type { DeckNode } from '../cards/types'
import { openFrame, mapPage } from './frame'
import { askInfo, codeMap, infoNow, withServer } from './info'
import { amend, drawingOf, homeOn, lookOf, mapNow, temp } from './look'
import { take } from './read'
import { CODEMAP } from './texts'
import type { Drawing, MapInfo, Spot, Spots } from './types'

/* What the map shows: the places that a message has changed or speaks of, which light up without a model, or a drawing. */
/** Its name above it, and why there is none. */
export const stand = createStore<{ name: string; no: { why?: string; folder?: string; setup?: MapInfo['setup'] } | null }>({ name: '', no: null })
export const urlOf = (info: MapInfo, path: string, more?: Record<string, string>): string =>
  `map/${info.key}/${path}${more ? `?${new URLSearchParams({ lang: settings.get().lang, ...info.scope, ...more })}` : ''}`
const shown = (n: DeckNode) => here()?.id === n.id

/** The places of a message, or of words in it; without a message those of the whole conversation. */
export function showSpots(o: { turn?: string; frag?: string; parent?: string | null } = {}): void {
  const s = session.get()
  if (!s) { whenRead(() => showSpots(o)); return }
  openNode(temp(s, { parent: homeOn(s, nodeOf(s, o.parent ?? '')), turn: o.turn ?? '', frag: (o.frag ?? '').slice(0, 1500) }, { spots: null }).id)
}
/** A drawing that is on the map of the project already. */
export function showLens(id: string): void {
  const s = session.get(), n = mapNow()
  if (!s) return
  openNode(nodeOf(s, id) ? id : temp(s, { parent: homeOn(s, n), turn: n?.turn ?? '' }, { lens: id }).id)
}

let count = 0
export async function showMap(s: Session, n: DeckNode): Promise<void> {
  const my = ++count, on = () => my === count && shown(n), t = textsNow(CODEMAP), look = lookOf(n)
  const info = await askInfo()
  if (!on()) return
  if (!info?.ok) { stand.set({ name: 'archlens', no: info ?? {} }); return }
  stand.set({ name: info.scope.scope === 'range' ? t.since(info.name) : t.now(info.name), no: null })
  const it = await openFrame(info)
  if (!on()) return
  if (!it) { stand.set({ name: 'archlens', no: { why: 'broken' } }); return }
  const { board } = it
  if (look.lens && !n.d) {
    const d = board.state.drawings.find((x) => x.id === look.lens) ?? (await withServer((local) => local.get<Drawing>(urlOf(info, 'api/lens', { id: look.lens! }))))
    if (!on()) return
    if (!d) { note(t.failed); showSpots({ turn: n.turn, parent: n.parent }); return }
    take(n, d, false)
    look.checked = true
  }
  if (n.d) {
    if (!look.draft && !look.checked) {
      /* the code may have gone on since it was drawn */
      const d = await withServer((local) => local.post<Drawing>(urlOf(info, 'api/drawings/check', {}), { drawing: n.d, scope: info.scope }))
      if (!on()) return
      if (Array.isArray(d?.nodes)) { n.d = { ...d, id: n.id }; look.checked = true; changed() }
    }
    void board.show(drawingOf(n)!, { step: here()?.i ?? 0, draft: look.draft }).then(() => { if (look.torn && shown(n)) board.reveal?.() })
    return
  }
  board.close(false)
  if (look.spots !== undefined) await findSpots(s, n)
  else board.places([])
}

export async function findSpots(s: Session, n: DeckNode): Promise<void> {
  const p = new URLSearchParams({ ...projectOf(s.chat), ...infoNow()?.scope })
  if (n.turn) p.append('turn', n.turn)
  if (n.frag) p.append('words', n.frag)
  const d = await withServer((local) => local.get<Spots>(`api/map/touched?${p}`))
  if (!shown(n)) return
  amend(n, { spots: Array.isArray(d?.places) ? d : { places: [], outside: [], kind: '' } })
  light(n)
}
/** They light up on the map; or only the one that is pointed at. */
export function light(n: DeckNode, only?: Spot): void {
  void mapPage().then((it) => { const { spots } = lookOf(n); if (it && spots && shown(n) && !it.board.open) it.board.places(only ? [only] : spots.places) })
}
/** The riddle is out: what gave the answer away turns round on the map too. */
export function tear(n: DeckNode, tell: boolean): void {
  if (lookOf(n).torn) return
  amend(n, { torn: true })
  if (tell) void mapPage().then((it) => it?.board.reveal?.())
}

/** The libraries that read code are fetched once, then the map opens by itself. */
export async function install(s: Session, n: DeckNode): Promise<void> {
  const setup = (x: MapInfo['setup']) => stand.set((was) => ({ ...was, no: { ...was.no, setup: x } }))
  setup({ state: 'running' })
  if (!(await withServer((local) => local.post('api/map/setup', {})))) { setup(undefined); return }
  const timer = setInterval(() => {
    void askInfo().then((it) => {
      if (!it || (!it.ok && it.setup?.state !== 'failed')) return
      clearInterval(timer)
      if (!shown(n)) return
      if (it.ok) void showMap(s, n)
      else setup(it.setup)
    })
  }, 1500)
}
/** What an agent has changed a moment ago lights up as well. */
export function goesOn(ended: boolean): void {
  const s = session.get(), n = mapNow(), was = codeMap.get()?.info?.key
  if (ended) void askInfo().then((it) => { if (it?.ok && it.key === was && mapNow()) void openFrame(it) })
  if (s && n && lookOf(n).spots && !n.frag && !making.has(n.id)) void findSpots(s, n)
}
