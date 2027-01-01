import { host, NAMES, providerFor } from '../../shared/api'
import { Aim, Guide, Press, Shot, type Page, type Request, type ShotPlace } from '../../shared/engines'
import { go } from '../../shared/navigation'
import { look } from '../../shared/settings/look'
import { settings } from '../../shared/settings/settings'
import { textsNow } from '../../shared/texts'
import { copyText } from '../../shared/ui/copy'
import { figureElement } from '../../shared/ui/figure'
import { note as say } from '../../shared/ui/toast'
import { hush, narrate } from '../../shared/voice'
import { answerOf, reading, type Turn } from '../conversations'
import { explainCards } from './cards/make'
import { changed, isEach, isFractal, isPlace, nodeOf, sameWay, turnOfNode } from './cards/nodes'
import { here } from './cards/player'
import { digs } from './cards/dig'
import type { Want } from './cards/types'
import { always, cardsFor, isBrief, onePage, wantsReal } from './ever'
import { isTopic } from './facts'
import { isLoose, material, stands, type Session } from './know'
import { current, drop, forget, lead, leads, live, remove, see, show, type Live } from './live'
import { askModel, canSearch, canSee, keepNote, marksOf } from './model'
import { keepWhile, session, whenRead } from './session'
import { makeSlides, namesSlides, takesSlides } from './slides'
import { EXPLAIN } from './texts'
import { asksAll } from './kinds'
import { moreTools } from './tools'
import { usual, wantsEach } from './ways/usual'
import { explainAs } from './ways/write'
import { MOST, saveTree, type Tree } from './tree'

const isPrint = () => look.get() === 'kolaz'

/** What lies with the open conversation; null until it has been read. */
export const treeNow = (): Tree | null => session.get()?.tree ?? null

/* ---- the page around one answer ---- */
/** The button under an error: the account is not connected. */
function connect(s: Session): HTMLElement | null {
  const it = host.get(), by = it ? providerFor(s.chat.source, settings.get().plan, it.ready) : 'claude'
  if (!it?.local || it.ready(by)) return null
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'btn'
  b.textContent = textsNow(EXPLAIN).connect(NAMES[by])
  b.onclick = () => go({ v: 'sets', d: 'model' })
  return b
}

/** They want to sit down with it: cards or a lesson open beside the conversation, and begin where the answer has left them. */
function wide(x: Live, r: Request & { learn?: boolean }): void {
  const { s, d } = x, c = r.card, q = Shot.subject(r.q, c?.q, d.q), parent = nodeOf(s, d.node ?? ''), at = parent ? turnOfNode(s, parent) : s.turns.find((t) => t.id === d.turn)
  const topic = isTopic(s.turns), pic = c?.pic as { panels?: unknown } | undefined, strip = c && pic?.panels ? { h: c.h, pic } : undefined, turn = topic || (q && isLoose(d, at, s.turns)) ? undefined : at, short = Shot.said(c), as = r.as === 'world' || (isPlace(parent) && !r.learn) ? 'world' : ''
  const way = isFractal(parent) && !r.learn ? { tell: 'fractal' as const } : cardsFor(r.q ?? '', { ...Aim.read(r.q || q), as }, r.learn)
  x.api.shut()
  if (parent) { explainAs({ q: q || r.q || d.q, parent: parent.id, turn, short, strip, ...way }); return }
  explainAs({ short, strip, ...way, ...(d.whole && !q ? { whole: true } : { turn, frag: d.frag, ...(q || topic ? { q: q || (at ? answerOf(at) : '') } : {}) }) })
}

function pageOf(x: Live): Page {
  const { s, d } = x, off = (): string[] => { const list = settings.get().toolsOff; return Array.isArray(list) ? list.map(String) : [] }
  return {
    lang: settings.get().lang, more: moreTools(),
    get off() { return off() },
    get how() { return settings.get().answer },
    get draws() { return settings.get().draw !== false },
    get freehand() { return settings.get().freehand === true },
    get sees() { return canSee(s) },
    get marks() { return canSee(s) ? marksOf() : undefined },
    get web() { return canSearch(s) },
    get wish() { return Guide.words(settings.get(), ['pictures']) },
    get memo() { return settings.get().memo },
    get adapt() { return settings.get().tell === 'aim' },
    always,
    fig(name, size) { const f = Press.fig(name, { strict: true }); return f ? figureElement(f, size) : null },
    art: (name, size, i) => figureElement(name, size, isPrint() ? Press.SETS[Press.hash(s.tree.doc.id) % Press.SETS.length][i % 2] : undefined),
    copy: (text) => void copyText(text),
    help: () => connect(s),
    near: () => messageOf(d),
    read: (lines, heard) => narrate(lines, 0, settings.get().lang, heard, () => {}),
    hush,
    material: (r) => material(s, d, r, x.facts),
    noted: (it, key) => { if (key) keepNote(s, it, parseInt(key, 10), { note: { ...it, key } }) },
    save() {
      if (!d.cards.length) return
      const at = stands(s, d)
      changed() // the map of thoughts shows it too
      saveTree(s.tree, at ? (doc) => ({ ...doc, ...at }) : undefined)
    },
    run: (prompt, o) => askModel(s, prompt, { ...o, kind: o.kind === 'draw' || o.kind === 'free' ? o.kind : 'shot' }),
    wide: (r) => wide(x, r),
    each: (r) => { if (namesSlides(r.q ?? '')) makeSlides({ shot: d, card: r.card, q: r.q }); else wide(x, r) },
    slides: (r) => makeSlides({ shot: d, card: r.card }),
    learn: (r) => wide(x, { ...r, learn: true }),
    remove() { forget(x); saveTree(s.tree) },
    close() {
      if (!d.cards.length) forget(x)
      if (leads(d.id)) lead('')
      document.getElementById('tkScroll')?.focus({ preventScroll: true })
    },
  }
}

/* where the words stand that the pictures of an answer are about */
function messageOf(d: ShotPlace): { all: HTMLElement; first: HTMLElement | null } | null {
  const turns = document.getElementById('tkTurns'), all = turns?.parentElement
  return all ? { all, first: d.whole ? null : turns.querySelector<HTMLElement>(`:scope>[data-id="${CSS.escape(d.turn)}"]`) } : null
}

/** The answer with this id, alive. */
export function liveOf(id: string): Live | undefined {
  const old = live.get(id), d = old?.d ?? session.get()?.tree.places.find((p) => p.id === id), s = session.get()
  if (old || !d || !s) return old
  const x = { s, d, facts: new Map(), follow: false } as unknown as Live
  x.api = Shot.mount(d, pageOf(x))
  /* it grows while it is written: the page follows as long as nobody scrolls */
  x.grows = new ResizeObserver(() => { if (x.follow) see(x) })
  x.grows.observe(x.api.root)
  live.set(id, x)
  return x
}

/* ---- asking ---- */
export interface Ask {
  q?: string
  turn?: Turn
  frag?: string
  points?: number
  want?: string
  whole?: boolean
  /** the open explanation: the answer stands over its cards */
  node?: string
  /** nobody asked: it was chosen in the settings */
  self?: boolean
  /** a topic that was typed by itself */
  topic?: boolean
}

function placeFor(s: Session, o: Ask, seen: Live | null): { d: ShotPlace; fresh: boolean } | null {
  const { turns, tree } = s, whole = !!o.whole, node = o.node ?? '', home = nodeOf(s, node)
  const turn = (!whole && (o.turn ?? (home && turnOfNode(s, home)))) || turns.findLast((t) => t.role === 'assistant') || turns.at(-1)
  if (!turn) return null
  const frag = whole ? '' : (o.frag ?? '').slice(0, 1500).trim(), size = answerOf(turn).length
  /* a question typed below goes on in the answer that is before their eyes; the same place asked twice is one answer */
  const goesOn = o.q && !frag && !whole && !o.turn && seen
  const old = node ? tree.places.find((x) => x.node === node) : goesOn ? goesOn.d : tree.places.find((x) => !x.node && x.turn === turn.id && x.frag === frag && !!x.whole === whole)
  if (old) {
    if (o.q || (old.size === size && (!whole || old.end === turns.length))) return { d: old, fresh: false }
    drop(s, old) // the conversation has gone on since
  }
  const d: ShotPlace = {
    id: `n${Math.random().toString(36).slice(2, 10)}`, turn: turn.id, node, frag, points: o.points ?? 0, q: o.q ?? '', whole, ask: !!o.q && !o.turn, size, end: turns.length,
    at: Date.now(), now: '', shut: false, cards: [],
  }
  tree.places.push(d)
  while (tree.places.length > MOST) drop(s, tree.places[0])
  return { d, fresh: true }
}
/** Explains a message, marked words, a question or all of it, in the place where it stands. */
export function explain(o: Ask): void {
  const s = session.get()
  if (!s) { whenRead(() => explain(o)); return }
  if (!o.self && takesSlides(o)) return
  const { tell } = settings.get()
  if (digs(s, o)) { explainCards({ q: o.q, lean: 'learn', brief: { kind: 'tour' } }); return }
  if (!o.want && (o.q ? wantsReal(o.q) : tell === 'real')) o = { ...o, want: 'real' }
  if (o.q && !o.want) { const undo = always(o.q); if (undo) say(textsNow(EXPLAIN).ever, { run: undo }) }
  if (!o.want && !o.self && !o.node && inCards(o)) return
  const at = placeFor(s, o, o.self ? null : current())
  if (!at) return
  const { d, fresh } = at
  show()
  const x = liveOf(d.id)
  if (!x) return
  x.follow = !o.self
  if (!o.self && !o.node) { lead(d.id); reading.set((n) => n + 1) }
  if (fresh || (!d.cards.length && !x.api.busy)) x.api.ask(first(o))
  else more(x, o)
  if (o.self) return
  /* it is on the page as soon as React has put it there */
  requestAnimationFrame(() => { see(x); x.api.root.focus({ preventScroll: true }) })
}
/** What is too big for a short answer, and everything for who has chosen cards, opens beside the conversation. */
function inCards(o: Ask): boolean {
  const { tell } = settings.get(), a = Aim.read(o.q ?? ''), brief = isBrief(), { q, turn, frag, whole } = o, s = session.get()!
  if (q && wantsEach(s, { q })) { explainAs({ q, turn, frag, tell: 'all' }); return true }
  /* there is no text beside which a short answer could stand, and the page says its answer just as soon */
  if (o.topic && q && tell === 'aim' && onePage()) { explainAs({ q, ...cardsFor(q, a), ...lengthOf(a.size, q) }); return true }
  if (brief && (!q || tell !== 'aim' || (a.as !== 'world' && a.size !== 'wide'))) return false
  if (!brief) { explainAs({ q, turn, frag, whole, ...usual(s, { q, turn, frag, whole }) }); return true }
  const x = !turn && !frag ? current() : null
  explainAs({ turn, frag, whole, q: x ? Shot.subject(q, x.api.card?.q, x.d.q) || q : q, ...(x ? { short: Shot.said(x.api.card) } : {}), ...cardsFor(q ?? '', a) })
  return true
}
/** How much somebody wants to read, when they have said so in the question. */
const lengthOf = (size: string, q: string): Pick<Want, 'brief'> =>
  (size === 'wide' ? { brief: { len: 'long' } } : /kr[oó]tk|w skr[oó]cie|zwi[eę][zź]l|\bbrief|in short|\bshort/i.test(q) ? { brief: { len: 'short' } } : {})
const first = (o: Ask): object => {
  if (o.want) return { want: o.want, q: o.q ?? '', key: o.q && o.want !== 'real' ? 'point' : o.want, bare: !o.q }
  return o.whole && !o.q ? { want: 'sum', q: '', key: 'point', bare: false } : Shot.start(o.q)
}
function more({ api }: Live, { q, want }: Ask): void {
  api.open()
  if (want && !q) api.pick(want)
  else if (q && want === 'real' && api.card?.want === 'real') api.fix(q)
  else if (q && want) api.ask({ want, q, key: Shot.keyOf(want, q) })
  else if (q) api.type(q)
}

/** The button "Concretes": about the question that was typed, about the answer on the screen, or about the whole conversation. */
export function concretes(q: string): void {
  const x = current()
  if (q) { explain({ q, want: 'real' }); return }
  if (x?.api.card) { x.follow = true; x.api.pick(Shot.keyAt('real', Shot.subjectOf(x.d.now))); return }
  const turns = session.get()?.turns ?? [], topic = isTopic(turns)
  explain({ want: 'real', whole: !topic && turns.length > 1, turn: topic ? turns[0] : undefined })
}
/** A question about words inside an answer goes on in that answer. */
export function askInside(id: string, q: string): void {
  const x = live.get(id)
  if (!x) return
  x.follow = true
  x.api.type(q)
}

/** A question typed below the open explanation: a short answer over its cards, or a branch of its own when it asks for much. */
export function askOver(id: string, q: string): void {
  const s = session.get(), n = s && nodeOf(s, id), a = Aim.read(q), brief = isBrief()
  if (!s || !n) return
  if (takesSlides({ q, node: id })) return
  const every = asksAll(q)
  if (brief && !every && a.as !== 'world' && a.size !== 'wide') { explain({ q, node: id }); return }
  const x = live.get(overCards(id)?.id ?? ''), short = brief && x && !x.d.shut ? Shot.said(x.api.card) : ''
  const way: Pick<Want, 'tell' | 'lean' | 'plain'> = every ? { tell: 'all' } : sameWay(n) ?? (brief ? cardsFor(q, a) : isEach(n) ? usual(s, {}) : { lean: n.world?.stage?.lean ?? '' })
  explainAs({ q, parent: id, turn: turnOfNode(s, n), ...way, ...(short ? { short } : {}) })
}
/** The short answer that stands over the open explanation. */
export const overCards = (id: string): ShotPlace | undefined => session.get()?.tree.places.find((d) => d.node === id)

/** 1 to 9 are its tabs, Escape folds it, without a click into it first. */
export function answerKey(key: string): boolean {
  const at = here(), over = at && overCards(at.id), x = at ? (over && !over.shut ? live.get(over.id) : null) : current()
  if (!x) return false
  if (key === 'Escape') { x.api.shut(); return true }
  if (!/^[1-9]$/.test(key) || Number(key) > Shot.TABS.length) return false
  x.follow = true
  x.api.pick(Shot.keyAt(Shot.TABS[Number(key) - 1], Shot.subjectOf(x.d.now)))
  return true
}

/* ---- which conversation it is ---- */
keepWhile((s) => [...live.values()].some((x) => x.s === s && x.api.busy))
/** Listens as long as the page is open. */
export function followShots(): () => void {
  let { lang } = settings.get()
  const clear = () => {
    live.forEach((x) => { if (x.s !== session.get() && !x.api.busy) remove(x) })
    show()
  }
  clear()
  const ends = [session.subscribe(clear), settings.subscribe(() => {
    if (settings.get().lang === lang) return
    lang = settings.get().lang
    /* every word in an answer is written when it is drawn: those at rest are drawn anew */
    live.forEach((x) => { if (!x.api.busy) remove(x) })
    show()
  })]
  return () => ends.forEach((end) => end())
}
/** The point of a reply that has just been finished, before it was read. */
export function bySelf(turn: Turn): void {
  if (!session.get()?.tree.places.some((d) => d.turn === turn.id)) explain({ turn, self: true })
}
