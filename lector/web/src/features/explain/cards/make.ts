import { brKnow, brOf, dgOn, dkLessonMore, dkLessonPrompt, dkMorePrompt, dkPrompt, md, mdEnd, mdPart } from 'lector:texts'
import { dw } from 'lector:forms'
import { Deck } from 'lector:engine'
import { Shot } from '../../../shared/engines'
import { settings } from '../../../shared/settings/settings'
import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import { allListed, answerOf } from '../../conversations'
import { factsForCards, isTopic, projectOf } from '../facts'
import type { Session } from '../know'
import { askModel, canSearch, keepNote } from '../model'
import { session } from '../session'
import { CODE, graspAsk, type TreeView } from './ask'
import { begin, during, giveUp, hasCards, noted, seenTo, settle } from './begin'
import { allNodes, cardsOf, changed, depthOf, faceOf, homeOf, isDeck, isLesson, jobsOf, keepNodes, making, newId, setJobs, tellOf, turnOfNode } from './nodes'
import { early, goToCard, here, nodeNow, openNode, speakOf, standAt } from './player'
import { CARDS } from './texts'
import type { DeckNode, Job, Want } from './types'
import { keepVersion, snap, step } from './versions'
import { lacking, meant } from './intent'
import { fromStrip, grown, nameMade, takeCards, takeChapters, takeLesson, type Writing } from './write'

/* what the code says about it; more cards of the same explanation use it again */
const facts = new Map<string, Promise<string>>()

export const viewOfTree = (s: Session): TreeView => ({ ...s.tree.doc, nodes: Object.fromEntries(allNodes(s).map((n) => [n.id, n])) })
export const typed = (s: Session, o: Want): string => [...new Set([isTopic(s.turns) ? answerOf(s.turns[0]).slice(0, 600) : '', o.q ?? '',
  o.refine ?? ''].filter(Boolean))].join('\n')
/* may this answer look things up itself, and what is said to it about that */
export const looks = (s: Session, o: Want, any = false): boolean => !!projectOf(s.chat) && (any || !!typed(s, o))
export const factsOf = (s: Session, o: Want): Promise<string> => factsForCards({ chat: s.chat, turns: s.turns, turn: o.turn, q: o.q ?? '', frag: o.frag ?? '', whole: false,
  all: o.tell === 'all', more: o.more })

/** Explains with cards, or as a lesson, beside the conversation. */
export function explainCards(o: Want): void {
  const s = session.get()
  if (!s) return
  const t = viewOfTree(s)
  o = { ...o, tell: 'show', lean: o.lean ?? '', page: !settings.get().cards }
  const n = begin(s, t, o)
  if (!n) return
  speakOf(s, n, o.depth ?? depthOf(n))
  const prompt = () => (o.lean === 'learn' ? dkLessonPrompt : dkPrompt)(t, n, o) + mdEnd(o, mdPart(o)) + graspAsk(s.tree.doc, o), found = factsOf(s, o)
  facts.set(n.id, found)
  openNode(n.id)
  void during(s, n, () => write(s, t, n, o, prompt, found))
}

async function write(s: Session, view: TreeView, n: DeckNode, o: Want, promptOf: () => string, found: Promise<string>): Promise<void> {
  const mends = !!o.refine && !o.brow, first = mends || dgOn(o) ? '' : promptOf(), t = textsNow(CARDS), seen = seenTo(s, o), stop = new AbortController()
  const w: Writing = { n, o, early: {}, seen: 0, source: '', heard: (x) => { if (seen != null) keepNote(s, x, seen) } }
  if (o.strip && o.page && o.lean !== 'learn' && !o.refine) { fromStrip(w); changed() }
  const tell = (x: { kick?: string; eye?: string }) => early.set((was) => ({ ...was, [n.id]: { ...was[n.id], ...x } }))
  const take = (text: string, end = false) => {
    text = noted(s, o, text)
    if (!text && !end) return
    if (!(o.lean === 'learn' ? takeLesson(w, text, end) : takeCards(w, text))) return
    if (w.early.kick) tell({ kick: String(w.early.kick) })
    changed()
  }
  let failed = ''
  try {
    const code = await found
    if (mends) await meant(s, view, n, o, code, stop.signal)
    if (dgOn(o)) await allListed() // a show of a whole field is chosen by what they work on
    speakOf(s, n, o.depth ?? depthOf(n))
    const prompt = first || promptOf(), full = prompt.split(CODE).join(code) + (looks(s, o) && !dgOn(o) ? `\n${Shot.looks}` : '')
    w.source = `${prompt.split(CODE)[0].split('<<<CONVERSATION').slice(1).join('')}${code}\n${o.q ?? ''}`
    const text = await askModel(s, full, {
      kind: o.deep ? 'best' : o.whole || o.tree || o.joins ? 'whole' : 'clear', signal: stop.signal, ...(dgOn(o) ? { web: canSearch(s) } : { asked: typed(s, o), look: looks(s,
        o) }), onText: (x) => take(x),
      onSee: (q) => tell({ eye: t.codeLook(q) }), onLook: (q) => { o.looked = (o.looked ?? 0) + 1; tell({ eye: t.webLook(q) }) },
    })
    take(`${text}\n`, true)
  } catch (e) { failed = e instanceof Error ? e.message : t.failed }
  grown(w)
  making.delete(n.id)
  if (!hasCards(n)) { giveUp(s, n, o, failed, () => explainCards(o)); return }
  if (failed) note(`${t.failed}: ${failed}`) // the cards that are there stay
  nameMade(w)
  const st = cardsOf(n)
  if (st.field) brKnow(st.field, { who: st.who, by: !!n.brief?.who, read: n.world?.title || n.title })
  if (o.refine) facts.delete(n.id)
  settle(s, n, o)
  await fill(s, n, o)
}
const filling = new Map<string, AbortController>()
/** What was agreed and is missing is written after the rest, and nobody is moved by it. */
async function fill(s: Session, n: DeckNode, o: Want): Promise<void> {
  const stop = new AbortController()
  filling.set(n.id, stop)
  for (const x of await lacking(s, n, o, stop.signal)) {
    if (stop.signal.aborted || making.has(n.id) || !isDeck(n)) return
    note(`${dw('lacks')}: ${x.what}`)
    const job: Job = { id: newId('j'), wish: x.what, quiet: true, after: x.after }
    setJobs(n, [...jobsOf(n), job])
    await run(s, n, job)
  }
}
/** Whoever says that something else was meant does not wait until the wrong thing is complete. */
export function stopFilling(n: DeckNode): void {
  filling.get(n.id)?.abort()
  filling.delete(n.id)
  jobsOf(n).filter((j) => j.quiet).forEach((j) => drop(n, j))
}

/* ---- more on request: an angle, another way to say one card, a depth ---- */
/** What was asked for when this one was made. */
export const origin = (s: Session, n: DeckNode): Want => ({
  whole: homeOf(n.id) === s.tree.doc.rootId || !!n.all, q: n.kind === 'question' ? n.label : '', frag: n.frag, turn: turnOfNode(s, n), parent: n.parent ?? undefined,
    tell: tellOf(n), lean: n.world?.stage?.lean ?? '', page: !settings.get().cards,
  brief: brOf(n) ?? undefined, ...(n.joins ? { joins: n.joins } : {}), ...(typeof n.since === 'number' && n.since >= 0 ? { more: n.since } : {}),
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
  void during(s, n, () => run(s, n, job))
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
  void during(s, n, () => run(s, n, j))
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
  const s = here()?.s
  note(md('done'), s && { run: () => step(s, n, -1) })
}

/** What was missing goes to the card it belongs to. */
function moveAfter(n: DeckNode, j: Job): void {
  const st = cardsOf(n), now = st.cards.find((c) => c.id === j.first)
  if (!now || now.id === j.after) return
  const rest = st.cards.filter((c) => c !== now), at = rest.findIndex((c) => c.id === j.after)
  if (at >= 0) st.cards = [...rest.slice(0, at + 1), now, ...rest.slice(at + 1)]
}

async function run(s: Session, n: DeckNode, j: Job): Promise<void> {
  const o: Want = { ...origin(s, n), job: j, depth: depthOf(n) }, stop = (j.stop = new AbortController()), lesson = isLesson(n) && !j.level, t = textsNow(CARDS)
  const w: Writing = { n, o, early: {}, seen: 0, source: '', heard: () => {} }, done = () => setJobs(n, jobsOf(n).filter((x) => x !== j))
  let count = 0
  if (j.level) j.cards = cardsOf(n).cards.filter((c) => !c.lv[j.level!])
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
    if (j.quiet && !j.got) { done(); return } // the explanation is whole without it
    if (!j.got && !(j.level && count)) {
      if (j.level) { note(`${t.failed}: ${why}`); done() } else { j.err = why || t.failed; changed() }
      return
    }
  } finally { grown(w) }
  if (j.how === 'mend') takePlace(n, j, w)
  if (j.after) moveAfter(n, j)
  done()
  keepNodes(s, n)
  const p = here()
  if (j.level || j.quiet || p?.id === n.id) return
  note(t.readyS + jobName(j), { label: t.opens, run: () => { if (session.get() === s) { openNode(n.id); if (j.first) goToCard(j.first) } } })
}
