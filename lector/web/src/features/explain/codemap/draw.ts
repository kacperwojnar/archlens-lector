import { mapAsk } from 'lector:codemap'
import { WOPIC } from 'lector:ways'
import { connected, providerFor, type Usage } from '../../../shared/api'
import { tierFor } from '../../../shared/api/choice'
import { spent } from '../../../shared/api/usage'
import { settings } from '../../../shared/settings/settings'
import { textsNow } from '../../../shared/texts'
import { why } from '../../../shared/texts/errors'
import { note } from '../../../shared/ui/toast'
import { short } from '../../../shared/words'
import { editsOf } from '../facts'
import type { Session } from '../know'
import { tellFor } from '../say'
import { session, whenRead } from '../session'
import { saveTree } from '../tree'
import { during } from '../cards/begin'
import { addNode, allNodes, changed, dropNode, isMap, keepNodes, making, newId, nodeOf, sizeOf } from '../cards/nodes'
import { here, openNode } from '../cards/player'
import type { DeckNode } from '../cards/types'
import { mapPage } from './frame'
import { askInfo } from './info'
import { amend, drawingOf, lookOf } from './look'
import { take } from './read'
import { urlOf } from './show'
import { CODEMAP, whyNot } from './texts'
import type { Drawing, Spot, Wish } from './types'

/* An agent explains by drawing on the map. archlens runs it and checks every line of the drawing against the code; this page tells its
   steps like the scenes of any other explanation. */
interface Line {
  error?: string; retry?: unknown; step?: { about?: string; places?: Spot[] }; drawing_starts?: unknown; again?: unknown
  draft?: Drawing; drawing?: Drawing; done?: unknown; usage?: Usage
}

function same(s: Session, o: Wish, frag: string): DeckNode | undefined {
  if (o.again || o.picks?.length) return undefined
  return allNodes(s).find((n) => isMap(n) && n.turn === (o.turn?.id ?? '') && (o.q ? n.label === o.q : !n.label && n.frag === frag.slice(0,
    300)) && (n.d || making.has(n.id)) && !lookOf(n).err)
}
export function drawOnMap(o: Wish, was?: DeckNode): void {
  const s = session.get()
  if (!s) { whenRead(() => drawOnMap(o, was)); return }
  const { turn } = o, frag = (o.frag ?? '').slice(0, 1500), old = was ? undefined : same(s, o, frag), root = s.tree.doc.rootId
  if (old) { openNode(old.id); return }
  const told = turn && allNodes(s).find((n) => n.turn === turn.id && n.kind === 'zoom' && !n.frag && n.world)
  const n: DeckNode = was ?? {
    id: newId('m'), parent: o.parent && nodeOf(s, o.parent) ? o.parent : told?.id ?? root, title: short(o.q || frag || textsNow(CODEMAP).name, 60), label: (o.q ?? '').slice(0,
      500), frag: frag.slice(0, 300),
    named: 0, guess: '', explained: 0, mark: '', kind: 'map', from: -1, at: Date.now(), turn: turn?.id ?? '', size: sizeOf(turn), world: null, slides: [], d: null,
  }
  n.d = n.world = null
  n.slides = []
  n.lang = settings.get().lang
  making.add(n.id)
  amend(n, { err: '', signedOut: false, doing: '', checked: false, torn: false, draft: false, wish: { ...o, frag } })
  addNode(s, n)
  openNode(n.id)
  void during(s, n, () => draw(s, n, { ...o, frag }))
}

async function draw(s: Session, n: DeckNode, o: Wish): Promise<void> {
  const t = textsNow(CODEMAP), look = lookOf(n), open = () => here()?.id === n.id && here()?.s === s, { lang, plan, quality } = settings.get(), lit: Spot[] = []
  let done: Drawing | null = null, err = '', last = ''
  const show = (d: Drawing, draft: boolean) => {
    const text = JSON.stringify([draft, d.nodes, d.edges, d.steps])
    if (text === last) return
    last = text
    look.checked = !draft
    take(n, d, draft)
    void mapPage().then((it) => { if (it && open() && n.d === d) void it.board.show(d, { draft, step: Math.max(0, Math.min(here()!.i, (n.slides as unknown[]).length - 1)) }) })
  }
  const heard = (e: Line) => {
    if (e.error) err = why({ message: e.error })
    else if (e.retry) amend(n, { doing: t.tries })
    else if (e.step) {
      amend(n, { doing: `${t.reads} ${e.step.about ?? ''}` })
      lit.push(...(e.step.places ?? []))
      void mapPage().then((it) => { if (it && open() && !it.board.open && lit.length) it.board.places(lit.slice(-4)) })
    } else if (e.drawing_starts) amend(n, { doing: e.again ? t.fixes : t.draws })
    else if (e.draft) { if (!e.again) show(e.draft, true) }
    else if (e.done) {
      done = e.drawing ?? null
      saveTree(s.tree, (doc) => ({ ...doc, ...spent({ usage: doc.usage, tokens: doc.tokens }, { text: '', usage: e.usage ?? null, by: providerFor(s.chat.source, plan,
        () => true) }, '') }))
    } else if (e.drawing) show(e.drawing, false)
  }
  try {
    const it = await connected(), info = await askInfo(), { doc } = s.tree
    if (!info?.ok || !it.local) throw new Error(whyNot(t, info))
    const provider = providerFor(s.chat.source, plan, it.ready), changedIn = (o.turn ? [o.turn] : s.turns).flatMap(editsOf).map((p) => p.d)
    look.signedOut = !it.ready(provider)
    await it.local.lines<Line>(urlOf(info, 'api/draw'), {
      id: n.id, question: mapAsk(o), lang, provider, tier: tierFor('whole', quality), scope: info.scope, start: o.start ?? '', picks: o.picks ?? [], context: tellFor(s.turns,
        o.turn),
      files: [...new Set(changedIn)].slice(0, 20), world: doc.place ? { place: doc.place, cast: doc.cast } : null, pictures: WOPIC, chat: { source: s.chat.source, id: s.chat.id,
        turn: n.turn },
    }, heard, new AbortController().signal)
  } catch (e) { err = why(e) }
  making.delete(n.id)
  if (done) show(done, false)
  if (done || (n.d && !look.draft)) {
    n.d = done ?? drawingOf(n)
    keepNodes(s, n)
    if (!open()) note(t.ready + n.title, { label: t.opens, run: () => { if (session.get() === s) openNode(n.id) } })
  } else {
    n.d = n.world = null
    n.slides = []
    amend(n, { err: err || t.failed })
    if (!open()) { dropNode(s, n.id); note(`${t.failed}${err ? `: ${err}` : ''}`) }
  }
  changed()
}
/** The same matter from another side. */
export function drawAnew(s: Session, n: DeckNode): void {
  drawOnMap({ again: { title: n.title, level: drawingOf(n)?.level }, frag: n.frag, q: n.label, turn: s.turns.find((t) => t.id === n.turn), parent: n.parent })
}
