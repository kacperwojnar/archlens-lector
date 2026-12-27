import { connected, host, NAMES, providerFor, type Host } from '../../shared/api'
import { spent } from '../../shared/api/usage'
import { Aim, Press, Real, Shot, type Api, type Note, type Page, type Request, type RunOptions, type ShotPlace } from '../../shared/engines'
import { go, openOld } from '../../shared/navigation'
import { look } from '../../shared/settings/look'
import { settings } from '../../shared/settings/settings'
import { createStore } from '../../shared/store'
import { textsNow } from '../../shared/texts'
import { why } from '../../shared/texts/errors'
import { copyText } from '../../shared/ui/copy'
import { figureElement } from '../../shared/ui/figure'
import { note as say } from '../../shared/ui/toast'
import { answerOf, keyOf, reading, talk, type Place, type Turn } from '../conversations'
import { always, wantsReal } from './ever'
import { isTopic, projectOf } from './facts'
import { material, stands, type Facts, type Session } from './know'
import { EXPLAIN } from './texts'
import { loadTree, MOST, saved, saveTree, type Tree } from './tree'

/* The short answers of the open conversation. shot.js draws one and leads it; here is where it stands, what the model may know, and
   what is kept. One that is being written goes on when another conversation is opened, and is kept with its own. */
export interface Live { s: Session; d: ShotPlace; api: Api; facts: Facts; follow: boolean; grows: ResizeObserver }
const live = new Map<string, Live>()
let open: Session | null = null
let last = '' // the answer that was asked for last: keys and further questions go there

/** Where answers stand in the open conversation, by the message. */
export const places = createStore<Record<string, Place[]>>({})
function show(): void {
  const out: Record<string, Place[]> = {}
  for (const d of open?.tree.places ?? []) (out[d.turn] ??= []).push({ id: d.id, frag: d.frag })
  places.set(out)
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const room = () => document.getElementById('tkScroll')
const isPrint = () => look.get() === 'kolaz'

/** What lies with the open conversation; null until it has been read. */
export const treeNow = (): Tree | null => open?.tree ?? null

/* ---- the page around one answer ---- */
const canLook = (s: Session, it: Host | undefined) =>
  settings.get().web !== false && !!it?.local && providerFor(s.chat.source, settings.get().plan, it.ready) === 'claude'

async function run(x: { s: Session }, prompt: string, o: RunOptions): Promise<string> {
  const it = await connected(), { s } = x
  let saw = false, text = prompt, { web } = o
  /* a name in the question that the model does not know is looked up, instead of being handed back */
  if (o.asked && !web && canLook(s, it)) { web = true; text += Real.lookup({ asked: o.asked, lang: settings.get().lang }) }
  try {
    const got = await it.ask(text, {
      signal: o.signal, src: s.chat.source, kind: o.kind === 'draw' ? 'draw' : 'shot', web, look: (o.look && projectOf(s.chat)) || undefined, onText: o.onText,
      onWait(w) {
        if (w.on === 'look') { saw = true; o.onSee?.(w.q ?? '') }
        else if (w.on === 'search') o.onLook?.(w.q ?? '')
        else if (w.on === 'retry') o.onWait?.(textsNow(EXPLAIN).retry)
        else if (!web && !saw) o.onWait?.('')
      },
    })
    saveTree(s.tree, (doc) => ({ ...doc, ...spent({ usage: doc.usage, tokens: doc.tokens }, got, text) }))
    if (got.usage) o.onRead?.(got.usage.read)
    return got.text
  } catch (e) {
    if (o.signal.aborted) throw new DOMException('', 'AbortError')
    throw new Error(why(e), { cause: e })
  }
}

function noted(s: Session, it: Note, key: string): void {
  if (!key) return
  const line = (x: unknown) => (typeof x === 'string' ? x.trim().slice(0, 300) : '')
  saveTree(s.tree, (doc) => ({ ...doc, note: { ...it, key }, goal: line(it.goal) || doc.goal, now: line(it.now) || doc.now, todo: line(it.todo), seen: parseInt(key, 10) }))
}

/** The button under an error: the account is not connected. */
function connect(s: Session): HTMLElement | null {
  const it = host.get(), by = it ? providerFor(s.chat.source, settings.get().plan, it.ready) : 'claude'
  if (!it?.local || it.ready(by)) return null
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'btn'
  b.textContent = textsNow(EXPLAIN).connect(NAMES[by])
  b.onclick = () => go({ v: 'sets' })
  return b
}

function remove(x: Live): void {
  x.api.drop()
  x.grows.disconnect()
  live.delete(x.d.id)
}
function forget(x: Live): void {
  x.s.tree.gone.add(x.d.id)
  x.s.tree.places = x.s.tree.places.filter((d) => d !== x.d)
  remove(x)
  show()
}

/** They want to sit down with it: that is on the old page for now, and it opens at this conversation. A question that was typed does
 *  not get lost on the way: it is answered here, and the rest is offered. */
function wide(x: Live, r: Request & { learn?: boolean }): void {
  const { chat } = x.s, t = textsNow(EXPLAIN)
  const leave = () => {
    if (!x.d.shut) x.api.shut()
    void saved().then(() => openOld({ v: 'chats', s: chat.source, c: chat.id }))
  }
  if (r.learn === false || !r.q) { leave(); return }
  const { want } = Aim.read(r.q)
  x.api.ask({ want, q: r.q, key: Shot.keyOf(want, r.q) })
  say(t.wider, { label: t.widerGo, run: leave })
}

function pageOf(x: Live): Page {
  const { s, d } = x, off = (): string[] => { const list = settings.get().toolsOff; return Array.isArray(list) ? list.map(String) : [] }
  return {
    lang: settings.get().lang, more: {},
    get off() { return off() },
    get how() { return settings.get().answer },
    get draws() { return settings.get().draw !== false },
    get web() { return canLook(s, host.get()) },
    get wish() { return settings.get().wish },
    get memo() { return settings.get().memo },
    get adapt() { return settings.get().tell === 'aim' },
    always,
    fig(name, size) { const f = Press.fig(name, { strict: true }); return f ? figureElement(f, size) : null },
    art: (name, size, i) => figureElement(name, size, isPrint() ? Press.SETS[Press.hash(s.tree.doc.id) % Press.SETS.length][i % 2] : undefined),
    copy: (text) => void copyText(text),
    help: () => connect(s),
    material: (r) => material(s, d, r, x.facts),
    noted: (it, key) => noted(s, it, key),
    save() {
      if (!d.cards.length) return
      const at = stands(s, d)
      saveTree(s.tree, at ? (doc) => ({ ...doc, ...at }) : undefined)
    },
    run: (prompt, o) => run(x, prompt, o),
    wide: host.get()?.local ? (r) => wide(x, r) : undefined,
    remove() { forget(x); saveTree(s.tree) },
    close() {
      if (!d.cards.length) forget(x)
      if (last === d.id) last = ''
      room()?.focus({ preventScroll: true })
    },
  }
}

/** The answer with this id, alive. */
export function liveOf(id: string): Live | undefined {
  const old = live.get(id), d = old?.d ?? open?.tree.places.find((p) => p.id === id)
  if (old || !d || !open) return old
  const x = { s: open, d, facts: new Map(), follow: false } as unknown as Live
  x.api = Shot.mount(d, pageOf(x))
  /* it grows while it is written: the page follows as long as nobody scrolls */
  x.grows = new ResizeObserver(() => { if (x.follow) see(x) })
  x.grows.observe(x.api.root)
  live.set(id, x)
  return x
}

/** The answer comes to the eyes: all of it when there is room, else from its beginning. */
function see(x: Live): void {
  const box = room()
  if (!box?.contains(x.api.root)) return
  const r = x.api.root.getBoundingClientRect(), b = box.getBoundingClientRect(), low = r.bottom - b.bottom + 14, high = r.top - b.top - 56
  const by = high < 0 ? high : low > 0 ? Math.min(low, high) : 0
  if (Math.abs(by) > 2) box.scrollBy({ top: by, behavior: still() ? 'auto' : 'smooth' })
}
/** Somebody scrolls: from now on they lead. */
export const letGo = (): void => live.forEach((x) => { x.follow = false })

/** The answer that is before their eyes, and not folded. */
function current(): Live | null {
  const x = live.get(last), box = room()
  if (!x || x.s !== open || x.d.shut || !box?.contains(x.api.root)) return null
  const r = x.api.root.getBoundingClientRect(), b = box.getBoundingClientRect()
  return r.bottom > b.top + 30 && r.top < b.bottom - 30 ? x : null
}

/* ---- asking ---- */
export interface Ask {
  q?: string
  turn?: Turn
  frag?: string
  points?: number
  want?: string
  whole?: boolean
  /** nobody asked: it was chosen in the settings */
  self?: boolean
}

function placeFor(s: Session, o: Ask, seen: Live | null): { d: ShotPlace; fresh: boolean } | null {
  const { turns, tree } = s, whole = !!o.whole, turn = (!whole && o.turn) || turns.findLast((t) => t.role === 'assistant') || turns.at(-1)
  if (!turn) return null
  const frag = whole ? '' : (o.frag ?? '').slice(0, 1500).trim(), size = answerOf(turn).length
  /* a question typed below goes on in the answer that is before their eyes; the same place asked twice is one answer */
  const old = o.q && !frag && !whole && !o.turn && seen ? seen.d : tree.places.find((x) => x.turn === turn.id && x.frag === frag && !!x.whole === whole)
  if (old) {
    if (o.q || (old.size === size && (!whole || old.end === turns.length))) return { d: old, fresh: false }
    drop(s, old) // the conversation has gone on since
  }
  const d: ShotPlace = {
    id: `n${Math.random().toString(36).slice(2, 10)}`, turn: turn.id, node: '', frag, points: o.points ?? 0, q: o.q ?? '', whole, ask: !!o.q && !o.turn, size, end: turns.length,
    at: Date.now(), now: '', shut: false, cards: [],
  }
  tree.places.push(d)
  while (tree.places.length > MOST) drop(s, tree.places[0])
  return { d, fresh: true }
}
function drop(s: Session, d: ShotPlace): void {
  const x = live.get(d.id)
  if (x) remove(x)
  s.tree.gone.add(d.id)
  s.tree.places = s.tree.places.filter((y) => y !== d)
}

/** Explains a message, marked words, a question or all of it, in the place where it stands. */
export function explain(o: Ask): void {
  const s = open, key = wanted
  /* asked while what lies with the conversation is still being read: it waits, and is not lost */
  if (!s) { void entering.then(() => { if (open && open.key === key) explain(o) }); return }
  if (o.q && !o.want && wantsReal(o.q)) o = { ...o, want: 'real' }
  else if (!o.q && !o.want && settings.get().tell === 'real') o = { ...o, want: 'real' }
  if (o.q && !o.want) { const undo = always(o.q); if (undo) say(textsNow(EXPLAIN).ever, { run: undo }) }
  const at = placeFor(s, o, o.self ? null : current())
  if (!at) return
  const { d, fresh } = at
  show()
  const x = liveOf(d.id)
  if (!x) return
  x.follow = !o.self
  if (!o.self) { last = d.id; reading.set((n) => n + 1) }
  if (fresh || (!d.cards.length && !x.api.busy)) x.api.ask(first(o))
  else more(x, o)
  if (o.self) return
  /* it is on the page as soon as React has put it there */
  requestAnimationFrame(() => { see(x); x.api.root.focus({ preventScroll: true }) })
}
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
  const topic = !!open && isTopic(open.turns)
  explain({ want: 'real', whole: !topic && (open?.turns.length ?? 0) > 1, turn: topic ? open?.turns[0] : undefined })
}
/** A question about words inside an answer goes on in that answer. */
export function askInside(id: string, q: string): void {
  const x = live.get(id)
  if (!x) return
  x.follow = true
  x.api.type(q)
}

/** 1 to 9 are its tabs, Escape folds it, without a click into it first. */
export function answerKey(key: string): boolean {
  const x = current()
  if (!x) return false
  if (key === 'Escape') { x.api.shut(); return true }
  if (!/^[1-9]$/.test(key) || Number(key) > Shot.TABS.length) return false
  x.follow = true
  x.api.pick(Shot.keyAt(Shot.TABS[Number(key) - 1], Shot.subjectOf(x.d.now)))
  return true
}

/* ---- which conversation it is ---- */
const cleared = () => live.forEach((x) => { if (x.s !== open && !x.api.busy) remove(x) })
let wanted = ''
let entering: Promise<void> = Promise.resolve()
async function enter(key: string): Promise<void> {
  wanted = key
  /* one that still writes there is found again as it is */
  const busy = [...live.values()].find((x) => x.s.key === key)?.s
  open = busy ?? null
  cleared()
  show()
  const { chat, turns } = talk.get()
  if (!chat || busy) return
  const tree = await loadTree(chat).catch(() => null)
  if (!tree || wanted !== key) return
  const now = talk.get()
  open = { key, chat: now.chat ?? chat, turns: now.turns.length ? now.turns : turns, tree }
  show()
}

/** When it was asked for in the settings: the agent has just finished a longer reply, and its point is there before it was read. */
function bySelf(was: string | undefined, now: string | undefined): void {
  const busy = (x?: string) => x === 'working' || x === 'writing', turn = open?.turns.at(-1)
  if (!settings.get().selfShot || !open || !busy(was) || busy(now) || turn?.role !== 'assistant' || answerOf(turn).length <= 420) return
  if (!open.tree.places.some((d) => d.turn === turn.id)) explain({ turn, self: true })
}

/** Listens as long as the page is open. */
export function followTalk(): () => void {
  let state: string | undefined, { lang } = settings.get()
  const heard = () => {
    const { chat, turns, got } = talk.get(), key = chat ? keyOf(chat) : ''
    if (!got) { if (key !== wanted && wanted) { wanted = ''; open = null; cleared(); show() } return }
    if (key !== wanted) { state = chat?.state; entering = enter(key); return }
    if (!open || !chat) return
    open.chat = chat
    open.turns = turns
    const was = state
    state = chat.state
    bySelf(was, state)
  }
  heard()
  const ends = [talk.subscribe(heard), settings.subscribe(() => {
    if (settings.get().lang === lang) return
    lang = settings.get().lang
    /* every word in an answer is written when it is drawn: those at rest are drawn anew */
    live.forEach((x) => { if (!x.api.busy) remove(x) })
    show()
  })]
  return () => ends.forEach((end) => end())
}
