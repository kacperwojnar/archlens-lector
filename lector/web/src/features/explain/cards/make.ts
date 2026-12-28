import { brKnow, brOf, brTake, dgOn, dkLessonMore, dkLessonPrompt, dkMorePrompt, dkPrompt, md, mdEnd, mdPart } from 'lector:texts'
import { dw } from 'lector:forms'
import { Deck } from 'lector:engine'
import { Shot } from '../../../shared/engines'
import { settings } from '../../../shared/settings/settings'
import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import { short } from '../../../shared/words'
import { answerOf } from '../../conversations'
import { factsForCards, isTopic, projectOf } from '../facts'
import type { Session } from '../know'
import { askModel, canSearch, keepNote } from '../model'
import { keepWhile, session } from '../session'
import { CODE, graspAsk, type TreeView } from './ask'
import { addNode, allNodes, cardsOf, changed, depthOf, dropNode, faceOf, isDeck, isLesson, jobsOf, keepNodes, making, newId, nodeOf, setJobs, sizeOf, turnOfNode } from './nodes'
import { early, goToCard, here, nodeNow, openNode, panel, speakOf, standAt } from './player'
import { CARDS } from './texts'
import type { DeckNode, Job, Want } from './types'
import { keepVersion, snap } from './versions'
import { grown, nameMade, takeCards, takeChapters, takeLesson, type Writing } from './write'

const at = new WeakMap<DeckNode, Session>()
const working = new Set<DeckNode>()
keepWhile((s) => [...working].some((n) => at.get(n) === s))
/* what the code says about it; more cards of the same explanation use it again */
const facts = new Map<string, Promise<string>>()

export const viewOfTree = (s: Session): TreeView => ({ ...s.tree.doc, nodes: Object.fromEntries(allNodes(s).map((n) => [n.id, n])) })
export const typed = (s: Session, o: Want): string => [...new Set([isTopic(s.turns) ? answerOf(s.turns[0]).slice(0, 600) : '', o.q ?? '', o.refine ?? ''].filter(Boolean))].join('\n')
/* may this answer look things up itself, and what is said to it about that */
export const looks = (s: Session, o: Want, any = false): boolean => !!projectOf(s.chat) && (any || !!typed(s, o))
export const factsOf = (s: Session, o: Want): Promise<string> => factsForCards({ chat: s.chat, turns: s.turns, turn: o.turn, q: o.q ?? '', frag: o.frag ?? '', whole: false })

/** While something is written into it, its conversation stays open here. */
export async function during(s: Session, n: DeckNode, run: () => Promise<void>): Promise<void> {
  at.set(n, s)
  working.add(n)
  try { await run() } finally { working.delete(n) }
}

/** One that is there already for the same thing, in the same way. */
function same(s: Session, o: Want, frag: string): DeckNode | undefined {
  const root = s.tree.doc.rootId, home = o.parent ?? root, lean = o.lean ?? '', size = sizeOf(o.turn)
  return allNodes(s).find((n) => {
    if (!(isDeck(n) || making.has(n.id)) || (n.world?.stage?.lean ?? n.lean ?? '') !== lean) return false
    if (o.whole) return n.id === root || !!n.all
    if (n.id === root || n.all) return false
    return o.q ? n.kind === 'question' && n.label === o.q && n.parent === home : n.kind === 'zoom' && !!o.turn && n.turn === o.turn.id && n.size === size && n.frag === frag.slice(0, 300)
  })
}
function blank(s: Session, o: Want, frag: string): DeckNode {
  const { rootId } = s.tree.doc, nodes = allNodes(s), { turn } = o, base = { named: 0, guess: '', explained: 0, from: -1, at: Date.now(), upto: -1, uptoSize: 0, since: -1, mark: '', slides: [], world: null }
  const root = nodeOf(s, rootId)
  if (o.whole) {
    /* the root is the whole conversation; when it was told in another way already, this one grows beside it */
    if (root && !root.world) return { ...root, slides: [] }
    return { ...base, id: newId('w'), parent: rootId, title: textsNow(CARDS).rootH, label: '', frag: '', kind: 'zoom', all: 1, turn: '', size: -1 }
  }
  /* words of an explained message grow from that message, a question from the place where it was asked */
  const up = o.parent ?? (frag && turn ? nodes.find((n) => n.turn === turn.id && n.kind === 'zoom' && !n.frag && n.world)?.id : undefined) ?? rootId, plain = turn ? answerOf(turn) : ''
  const title = short(o.q || frag || plain.replace(/[#*`>|]/g, '').trim(), 60)
  return { ...base, id: newId('w'), parent: up, title, label: (o.q || plain).slice(0, 500), frag: frag.slice(0, 300), kind: o.q ? 'question' : 'zoom', turn: turn?.id ?? '', size: sizeOf(turn),
    ...(o.joins ? { joins: o.joins } : {}), ...(o.near ? { near: o.near } : {}) }
}

/** Explains with cards, or as a lesson, beside the conversation. */
export function explainCards(o: Want): void {
  const s = session.get()
  if (!s) return
  const frag = (o.frag ?? '').slice(0, 1500), t = viewOfTree(s)
  o = { ...o, frag, tell: 'show', lean: o.lean ?? '' }
  if (!o.whole && !o.q && !o.turn) o.turn = s.turns.findLast((x) => x.role === 'assistant') ?? s.turns.at(-1)
  const old = o.node ? undefined : same(s, o, frag)
  if (old) { openNode(old.id); return }
  brTake(t, o)
  const n = o.node ?? blank(s, o, frag)
  /* the one that is there stays behind the new one, and comes back when that fails */
  if (o.node) { o.old = snap(n); o.back = { ...n }; n.world = null; n.slides = [] }
  if (o.brief) n.brief = o.brief
  n.lean = o.lean
  n.lang = settings.get().lang
  if (o.whole) { n.upto = s.turns.at(-1)?.n ?? -1; n.uptoSize = sizeOf(s.turns.at(-1)) }
  addNode(s, n)
  making.add(n.id)
  t.nodes[n.id] = n
  speakOf(s, n, o.depth ?? depthOf(n))
  const lesson = o.lean === 'learn', prompt = (lesson ? dkLessonPrompt : dkPrompt)(t, n, o) + mdEnd(o, mdPart(o)) + graspAsk(s.tree.doc, o), found = factsOf(s, o)
  facts.set(n.id, found)
  openNode(n.id)
  void write(s, n, o, prompt, found)
}

async function write(s: Session, n: DeckNode, o: Want, prompt: string, found: Promise<string>): Promise<void> {
  const t = textsNow(CARDS), last = s.turns.at(-1)?.n ?? -1, seen = !o.turn || o.turn.n >= last - 4 ? last : null, stop = new AbortController()
  const w: Writing = { n, o, early: {}, seen: 0, source: '', heard: (x) => { if (seen != null) keepNote(s, x, seen) } }
  const tell = (x: { kick?: string; eye?: string }) => early.set((was) => ({ ...was, [n.id]: { ...was[n.id], ...x } }))
  at.set(n, s)
  working.add(n)
  const take = (text: string, end = false) => {
    if (o.grasp) {
      const cut = Shot.noteCut(text)
      if (cut) {
        if (cut.note && !o.noted) { o.noted = true; keepNote(s, cut.note, parseInt(o.grasp, 10), { note: { ...cut.note, key: o.grasp } }) }
        text = cut.text
      }
    }
    if (!text && !end) return
    if (!(o.lean === 'learn' ? takeLesson(w, text, end) : takeCards(w, text))) return
    if (w.early.kick) tell({ kick: String(w.early.kick) })
    changed()
  }
  let failed = ''
  try {
    const code = await found, full = prompt.split(CODE).join(code) + (looks(s, o) && !dgOn(o) ? `\n${Shot.looks}` : '')
    w.source = `${prompt.split(CODE)[0].split('<<<CONVERSATION').slice(1).join('')}${code}\n${o.q ?? ''}`
    const text = await askModel(s, full, {
      kind: o.whole || o.tree || o.joins ? 'whole' : 'clear', signal: stop.signal, ...(dgOn(o) ? { web: canSearch(s) } : { asked: typed(s, o), look: looks(s, o) }), onText: (x) => take(x),
      onSee: (q) => tell({ eye: t.codeLook(q) }), onLook: (q) => { o.looked = (o.looked ?? 0) + 1; tell({ eye: t.webLook(q) }) },
    })
    take(`${text}\n`, true)
  } catch (e) { failed = e instanceof Error ? e.message : t.failed }
  grown(w)
  working.delete(n)
  making.delete(n.id)
  const ok = isDeck(n) && (cardsOf(n).came.length > 0 || cardsOf(n).cards.length > 0), p = here(), open = p?.id === n.id && p.s === s
  if (!ok && o.old?.world) {
    Object.assign(n, o.back)
    changed()
    note(t.failed + (failed ? `: ${failed}` : ''))
    return
  }
  if (!ok) {
    n.world = null
    if (n.id !== s.tree.doc.rootId) dropNode(s, n.id)
    if (open) panel.set((x) => x && { ...x, fail: { why: failed, again: () => explainCards(o) } })
    else note(t.failed + (failed ? `: ${failed}` : ''))
    changed()
    return
  }
  if (failed) note(`${t.failed}: ${failed}`) // the cards that are there stay
  nameMade(w)
  const st = cardsOf(n)
  if (st.field) brKnow(st.field, { who: st.who, by: !!n.brief?.who, read: n.world?.title || n.title })
  if (o.refine && o.old?.world) {
    keepVersion(n, o.old, o.refine)
    n.redone = Date.now()
    facts.delete(n.id)
    if (open) note(md('done'))
  }
  keepNodes(s, n)
  changed()
  if (!open) note(t.readyS + n.title, { label: t.opens, run: () => { if (session.get() === s) openNode(n.id) } })
}

/* ---- more on request: an angle, another way to say one card, a depth ---- */
/** What was asked for when this one was made. */
export const origin = (s: Session, n: DeckNode): Want => ({
  whole: n.id === s.tree.doc.rootId || !!n.all, q: n.kind === 'question' ? n.label : '', frag: n.frag, turn: turnOfNode(s, n), parent: n.parent ?? undefined, tell: 'show', lean: n.world?.stage?.lean ?? '',
  brief: brOf(n) ?? undefined, ...(n.joins ? { joins: n.joins } : {}),
})
export function another(n: DeckNode, lean: string): void {
  const s = session.get()
  if (!s) return
  if (making.has(n.id)) { note(textsNow(CARDS).waitOther); return }
  const b = brOf(n), who = b?.who ?? n.world?.stage?.who
  explainCards({ ...origin(s, n), lean, ...(who ? { brief: { ...b, who } } : {}) })
}

export const jobName = (j: Job): string => j.wish || dw(j.a ?? j.how ?? 'another')
export function want(j: Omit<Job, 'id'>): void {
  const s = session.get(), n = nodeNow()
  if (!s || !n || !isDeck(n)) return
  const jobs = jobsOf(n), twin = jobs.find((x) => x.a === j.a && x.re === j.re && x.how === j.how && x.wish === j.wish && x.level === j.level)
  if (twin) { if (!twin.level) goToCard(twin.id); return }
  const there = !j.re && !j.level && j.a !== 'own' ? cardsOf(n).cards.find((c) => c.a === j.a && !c.re) : undefined
  if (there) { goToCard(there.id); return }
  if (jobs.filter((x) => !x.err).length >= 3) { note(textsNow(CARDS).waitOther); return }
  const job: Job = { ...j, id: newId('j'), ...(j.how === 'mend' ? { snap: snap(n) } : {}) }
  setJobs(n, [...jobs, job])
  void run(s, n, job)
  if (!job.level) goToCard(job.id)
}
export function drop(n: DeckNode, j: Job): void {
  j.stop?.abort()
  setJobs(n, jobsOf(n).filter((x) => x !== j))
  if (j.re) goToCard(j.re)
}
export function retry(n: DeckNode, j: Job): void {
  const s = session.get()
  if (!s) return
  j.err = ''
  changed()
  void run(s, n, j)
}

/** The new one was written beside the old one, so that it can be read while it grows; now it takes its place. What was told together may
 *  have become several, one after another. */
function takePlace(n: DeckNode, j: Job, w: Writing): void {
  grown(w)
  const st = cardsOf(n), old = st.cards.find((c) => c.id === j.re), now = st.cards.find((c) => c.id === j.first)
  if (!old || !now || !j.snap) return
  const more = [...(w.o.chapters ?? []).map((x) => x.c), ...(w.o.made ?? [])].filter((c) => c !== now && st.cards.includes(c)), was = [j.id, now.id]
  keepVersion(n, j.snap, j.wish ?? '', faceOf(n, old).h)
  for (const c of [now, ...more]) Object.assign(c, { re: old.re || '', a: old.a, own: old.own || '' })
  Object.assign(now, { id: old.id, story: old.story })
  st.cards = st.cards.filter((c) => c !== now && !more.includes(c)).map((c) => (c === old ? now : c))
  let at = st.cards.indexOf(now) + 1
  while (more.length && st.cards.at(at)?.re === old.id && at < st.cards.length) at++
  st.cards.splice(at, 0, ...more)
  j.first = old.id
  standAt(was, old.id)
  note(md('done'))
}

async function run(s: Session, n: DeckNode, j: Job): Promise<void> {
  const o: Want = { ...origin(s, n), job: j, depth: depthOf(n) }, stop = (j.stop = new AbortController()), lesson = isLesson(n) && !j.level, t = textsNow(CARDS)
  const w: Writing = { n, o, early: {}, seen: 0, source: '', heard: () => {} }, done = () => setJobs(n, jobsOf(n).filter((x) => x !== j))
  let count = 0
  if (j.level) j.cards = cardsOf(n).cards.filter((c) => !c.lv[j.level!])
  at.set(n, s)
  working.add(n)
  const take = (text: string, end = false) => {
    const got = lesson ? takeChapters(w, Deck.lesson(text.trimStart().startsWith('#') ? `x\n\n${text}` : text, end).cards) : takeCards(w, text)
    if (!got) return
    count++
    changed()
  }
  try {
    const found = facts.get(n.id) ?? factsOf(s, o)
    facts.set(n.id, found)
    const code = await found
    if (stop.signal.aborted) return
    speakOf(s, n, o.depth)
    const prompt = (lesson ? dkLessonMore : dkMorePrompt)(viewOfTree(s), n, o, j).split(CODE).join(code) + (looks(s, o, !j.level) ? `\n${Shot.looks}` : '')
    w.source = prompt
    take(`${await askModel(s, prompt, { kind: 'clear', signal: stop.signal, asked: j.wish || typed(s, o), look: looks(s, o, !j.level), onText: (x) => take(x) })}\n`, true)
    if (!count) throw new Error(t.failed)
  } catch (e) {
    if (stop.signal.aborted) return
    const why = e instanceof Error ? e.message : ''
    if (!j.got && !(j.level && count)) {
      if (j.level) { note(`${t.failed}: ${why}`); done() } else { j.err = why || t.failed; changed() }
      return
    }
  } finally {
    grown(w)
    working.delete(n)
  }
  if (j.how === 'mend') takePlace(n, j, w)
  done()
  keepNodes(s, n)
  const p = here()
  if (!j.level && p?.id !== n.id) note(t.readyS + jobName(j), { label: t.opens, run: () => { if (session.get() === s) { openNode(n.id); if (j.first) goToCard(j.first) } } })
}
