import { mdEnd, mdPart } from 'lector:texts'
import { everyOf, evKind, woAllPrompt, woKeepPlace, woPrompt, woTaught, type EachItem } from 'lector:ways'
import { Plate, Shot } from '../../../shared/engines'
import { settings } from '../../../shared/settings/settings'
import { keep, kept } from '../../../shared/settings/storage'
import { textsNow } from '../../../shared/texts'
import { tellStory } from '../cards/aloud'
import { CODE, graspAsk, type TreeView } from '../cards/ask'
import { begin, during, giveUp, noted, seenTo, settle } from '../cards/begin'
import { worldOf } from '../cards/blocks'
import { objectsIn } from '../cards/lines'
import { meant } from '../cards/intent'
import { explainCards, factsOf, looks, origin, typed, viewOfTree } from '../cards/make'
import { changed, isEach, making } from '../cards/nodes'
import { early, openNode, speakOf } from '../cards/player'
import type { DeckNode, Tell, Want, World } from '../cards/types'
import { everyOne, type Found } from '../facts'
import type { Session } from '../know'
import { askModel, keepNote } from '../model'
import { session } from '../session'
import { saveTree } from '../tree'
import { sceneFrom, scenesOf } from './scenes'
import { CARDS } from '../cards/texts'
import { WAYS } from './texts'

/* A list of all of them, one after another, and a story in an imagined place: asked for, and put into the thought line by line. */
type Loose = Record<string, unknown>
const S = (x: unknown, n: number): string => (typeof x === 'string' ? x.trim().slice(0, n) : '')
const questions = (x: unknown): string[] => (Array.isArray(x) ? x : []).map((q) => S(q, 120)).filter(Boolean).slice(0, 3)
const kindOf = (o: Want) => (o.deep ? 'best' : o.whole || o.tree || o.joins ? 'whole' : o.tell === 'all' ? 'each' : settings.get().quality !== 'fast' ? 'clear' : o.q && o.q.length <= 140 ? 'ask' : 'each')

/** Explains in the way that is named in `tell`; without one, with cards. */
export function explainAs(o: Want): void {
  if (!o.tell || o.tell === 'show') { explainCards(o); return }
  const s = session.get()
  if (!s) return
  const { doc } = s.tree, t: TreeView = { ...viewOfTree(s), place: doc.place, cast: [...((doc.cast as unknown[] | undefined) ?? [])] }
  o = { ...o }
  const n = begin(s, t, o)
  if (!n) return
  speakOf(s, n)
  early.set((was) => ({ ...was, [n.id]: {} }))
  const write = o.tell === 'all' ? list(s, t, n, o) : story(s, t, n, o)
  openNode(n.id)
  if (o.tell === 'world') tellStory()
  void during(s, n, () => write)
}
/** The same once more, or more exactly. */
export function redo(s: Session, n: DeckNode, deep: boolean): void {
  if (making.has(n.id)) return
  const again = { place: n.world?.place || String(s.tree.doc.place ?? '') }
  explainAs({ ...origin(s, n), node: n, ...(deep ? { deep } : { again }) })
}
/** Makes the way that the open page stands for. */
export function make(s: Session, own: DeckNode, tell: Tell, lean: string): void {
  explainAs({ ...origin(s, own), swap: own, tell, lean, brief: undefined })
}

const cardsText = () => textsNow(CARDS)
const tellEarly = (n: DeckNode, x: { kick?: string; eye?: string }) => early.set((was) => ({ ...was, [n.id]: { ...was[n.id], ...x } }))
const lookSaid = (n: DeckNode) => ({ onSee: (q: string) => tellEarly(n, { eye: cardsText().codeLook(q) }), onLook: (q: string) => tellEarly(n, { eye: cardsText().webLook(q) }) })
function named(s: Session, n: DeckNode): void {
  if (n.id !== s.tree.doc.rootId && n.world?.title && (n.kind !== 'question' || n.joins)) { n.title = n.world.title; n.named = 1 }
}

/* ---- in an imagined place ---- */
async function story(s: Session, t: TreeView, n: DeckNode, o: Want): Promise<void> {
  if (o.refine && !o.brow) { await meant(s, t, n, o, await factsOf(s, o), new AbortController().signal); speakOf(s, n) }
  const prompt = woPrompt(t, n, o) + mdEnd(o, mdPart(o)) + graspAsk(s.tree.doc, o), seen = seenTo(s, o)
  let at = 0, first: Loose = {}, failed = ''
  const head = (x: Loose) => {
    const from = o.past ?? [], known = Object.values(t.nodes)
    const links = (Array.isArray(x.links) ? (x.links as (Loose | null)[]) : []).map((l) => ({ to: from[Number(l?.to) - 1] ?? known.find((y) => y !== n && y.title === l?.to)?.id ?? '', how: l?.how }))
    const w = worldOf({ ...first, ...x, links: links.filter((l) => l.to && l.to !== n.id && l.to !== n.of) })
    if (!w) return
    n.world = w
    named(s, n)
    woKeepPlace(t, w, o)
    if (settings.get().place === 'new') keep('used', [...kept<string[]>('used', []).filter((p) => p !== w.place), w.place].slice(-12))
    if (seen != null) keepNote(s, { goal: x.goal, now: x.now, todo: w.todo }, seen)
  }
  const line = (x: Loose) => {
    if (!x.world && typeof x.gist === 'string' && typeof x.place === 'string') x.world = x // its outer bracket was lost
    if (S(x.kick, 200) && !x.world && !x.h) { first = { kick: x.kick, pull: S(x.pull, 200) }; tellEarly(n, { kick: S(x.kick, 200) }); return }
    if (x.world && typeof x.world === 'object') { head({ goal: x.goal, now: x.now, ...(x.world as Loose) }); if (typeof x.h !== 'string') return } // a hurried answer puts the first scene on the same line
    if (Array.isArray(x.next)) { if (n.world) n.world.next = questions(x.next); return }
    const scene = sceneFrom(x)
    if (!scene) return
    if (scene.aha && scenesOf(n).some((y) => y.aha)) scene.aha = false // one click in one story
    n.world ??= worldOf({ ...first, gist: (scene.points as string[])[0] || scene.title, place: S(t.place, 90) || scene.title, title: n.title })
    n.slides = [...((n.slides ?? []) as Loose[]), scene]
  }
  const take = (text: string) => {
    const r = objectsIn(noted(s, o, text), at)
    at = r.end
    r.out.forEach(line)
    if (r.out.length) changed()
  }
  try {
    const code = await factsOf(s, o), look = looks(s, o), full = prompt.split(CODE).join(code) + (look ? `\n${Shot.looks}` : '')
    const ask = { kind: kindOf(o), signal: new AbortController().signal, asked: typed(s, o), look, onText: take, ...lookSaid(n) } as const
    take(`${await askModel(s, full, ask)}\n`)
  } catch (e) { failed = e instanceof Error ? e.message : ' ' }
  making.delete(n.id)
  if (!n.world || !scenesOf(n).length || failed) { giveUp(s, n, o, failed.trim(), () => explainAs(o)); return }
  saveTree(s.tree, (doc) => ({ ...doc, place: t.place, cast: t.cast }))
  settle(s, n, o, textsNow(WAYS).readyW)
}

/* ---- all of them, one after another ---- */
const LOT = 8, AT_ONCE = 4
function item(n: DeckNode, x: Loose): void {
  const e = n.world!.every!, got = woTaught(x), y = e.code ? (e.items[Number(x.i) - 1] as EachItem | undefined) : undefined
  if (e.code) { if (y) Object.assign(y, got); return }
  if (!S(x.n, 90) || e.items.length >= 80) return
  const wire = (z: unknown) => (S(z, 120) ? [{ m: S(z, 120), via: '', by: null }] : [])
  e.items.push({ n: S(x.n, 90), path: '', line: 0, s: S(x.s, 60), of: '', ep: [], from: wire(x.from), to: wire(x.to), ...got })
  e.count = e.total = e.items.length
}
/** One line of an answer. */
function line(s: Session, n: DeckNode, x: Loose): void {
  if (!isEach(n)) n.world = worldOf({ gist: n.title, title: n.title, every: { items: [] } })
  const w = n.world!, e = w.every!
  if (S(x.kick, 200)) {
    w.kick = w.gist = S(x.kick, 200)
    if (S(x.title, 70) && !e.code) w.title = S(x.title, 70)
    named(s, n)
    if (!x.odd && !x.next) return
  }
  if (x.pic && typeof x.pic === 'object' && !x.does) e.pic = Plate.clean(x.pic) ?? e.pic
  if (S(x.s, 60) && S(x.is, 140) && !x.does) e.is[S(x.s, 60)] = S(x.is, 140)
  if (S(x.does, 700)) item(n, x)
  if (Array.isArray(x.odd)) e.odd = x.odd.map((y) => S(y, 320)).filter(Boolean).slice(0, 3)
  if (Array.isArray(x.next)) w.next = questions(x.next)
}
/** Eight things in one answer, so that each is read with care. */
function lotsOf(many: number): [number, number][] {
  const lots = Array.from({ length: Math.ceil(many / LOT) }, (_, i): [number, number] => [i * LOT, Math.min(many, (i + 1) * LOT)]), rest = many % LOT
  if (lots.length > 1 && rest && rest < 3) lots.splice(-2, 2, [lots.at(-2)![0], many])
  return lots
}
/** The list is there as soon as the code has been read; the sentences come from several answers at once. */
async function list(s: Session, t: TreeView, n: DeckNode, o: Want): Promise<void> {
  const one = async (found: Found | null, from = 0, to = 0) => {
    speakOf(s, n)
    const prompt = woAllPrompt(t, n, o, found, from, to) + (found ? '' : mdEnd(o.refine ? o : {}, 'line'))
    let at = 0
    const take = (text: string) => { const r = objectsIn(text, at); at = r.end; r.out.forEach((x) => line(s, n, x)); if (r.out.length) changed() }
    take(`${await askModel(s, prompt, { kind: kindOf(o), signal: new AbortController().signal, asked: typed(s, o), onText: take, ...lookSaid(n) })}\n`)
  }
  let failed = ''
  const why = (e: unknown) => { failed ||= e instanceof Error ? e.message : ' ' }
  const found = await everyOne({ chat: s.chat, turns: s.turns, turn: o.turn, q: o.q ?? '', frag: o.frag ?? '', whole: false })
  if (!found) await one(null).catch(why)
  else {
    const name = `${found.count} ${evKind(found.kind, found.count)}`, many = found.items.length, lots = lotsOf(many), work = async () => { for (let l = lots.shift(); l; l = lots.shift()) await one(found, ...l).catch(why) }
    n.world = worldOf({ gist: name, title: name + (found.where ? ` · ${found.where}` : ''), every: everyOf({ ...found, code: true }) })
    named(s, n)
    changed()
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, lots.length) }, work))
    /* whatever an answer has left out is asked for once more */
    const left = n.world!.every!.items.flatMap((x, i) => (x.does ? [] : [i]))
    if (left.length && left.length < many) await one(found, left[0], Math.min(many, left.at(-1)! + 1)).catch(() => {})
  }
  making.delete(n.id)
  const e = (n.world as World | null)?.every
  if (!e || (found ? !e.items.some((x) => x.does) : failed)) { giveUp(s, n, o, failed.trim() || textsNow(WAYS).noWords, () => explainAs(o)); return }
  settle(s, n, o)
}
