import { brWay, brWhom, dgTail } from 'lector:texts'
import { Deck } from 'lector:engine'
import { dw } from 'lector:forms'
import { Stage } from '../../../shared/engines'
import { short } from '../../../shared/words'
import { blockOf, sentences, stepOf, worldOf } from './blocks'
import { objectsIn } from './lines'
import { cardsOf, isDeck, keyOfStage, newId, runName, stageOf } from './nodes'
import type { Block, DeckCard, DeckNode, Want, World } from './types'

/* Puts what a model is writing into an explanation, line by line and while a line is still growing. Each function says whether
   something new can be seen. */
type Loose = Record<string, unknown>
const text = (x: unknown, n: number) => (typeof x === 'string' ? x.trim().slice(0, n) : '')
const questions = (x: unknown) => (Array.isArray(x) ? x : []).filter((q): q is string => typeof q === 'string' && !!q.trim()).map((q) => q.trim().slice(0, 120)).slice(0, 3)
const MOST = 40
/** What was asked for and what it was made from; early: the first sentence, before the rest of the head is there. */
export interface Writing { n: DeckNode; o: Want; early: Loose; seen: number; source: string; heard: (x: { goal?: unknown; now?: unknown; todo?: string }) => void }

function head(w: Writing, x: Loose): boolean {
  const world = worldOf({ ...w.early, ...x, stage: stageOf({ lean: w.o.lean ?? '', ...((x.stage as Loose | undefined) ?? {}) }) })
  if (!world) return false
  w.n.world = world
  if (w.o.deal) cardsOf(w.n).got = w.o.deal.got
  tellReader(w, null)
  return true
}
function open(w: Writing) {
  if (!w.n.world) head(w, { gist: w.early.kick || w.n.title, title: w.n.title })
  return cardsOf(w.n)
}
/** The page begins with the pictures that they have just seen, at once, and what is written goes on from them. */
export function fromStrip(w: Writing): void {
  const { h, pic } = w.o.strip!
  if (head(w, { kick: Deck.print(h), title: w.n.title, gist: Deck.print(h) })) open(w).key = keyOfStage({ block: 'pic', pic })
}
/** The model says for whom it writes, before anything else; a level that was left open is known from here on. */
function tellReader(w: Writing, x: unknown): void {
  const { n, o } = w
  if (x) {
    const f = brWhom(x)
    if (o.deal) f.got = o.deal.got
    if (f.field || f.whom || f.who || f.got) {
      if (o.depth) f.who = o.depth
      else if (f.who) o.depth = f.who as Want['depth']
      o.whom = f
    }
  }
  if (isDeck(n) && o.whom && (cardsOf(n).whom !== o.whom.whom || cardsOf(n).got !== o.whom.got)) Object.assign(cardsOf(n), o.whom)
}
function named(w: Writing): void {
  const { n } = w
  if (n.kind !== 'root' && n.kind !== 'question' && n.world?.title) { n.title = n.world.title; n.named = 1 }
}
function ending(w: Writing, x: Loose): void {
  const st = open(w)
  st.rule = Deck.print(text(x.rule, 200))
  st.not = Deck.print(text(x.not, 260))
  st.hook = Deck.hook(x.hook)
  if (x.ways) st.ways = brWay(x.ways)
  if (w.o.page) more(w, x)
  w.n.world!.next = questions(x.next)
}

/** On the one page the reader gets the answer first, so what belongs to all of it comes with the last line. */
function more(w: Writing, x: Loose): void {
  const st = open(w), { n, o } = w, came = Stage.cameOf(x.came), world = n.world!
  if (came.length) st.came = came
  if (Array.isArray(x.words)) st.words = Stage.wordsOf(x.words)
  if (Array.isArray(x.offer)) st.offer = Deck.offerOf(x.offer)
  if (Array.isArray(x.links)) world.links = linksOf(o, n, x.links as Loose[])
  world.todo = todoOf(came) || world.todo
  if (x.goal || x.now) w.heard({ goal: x.goal, now: x.now, todo: world.todo })
}
const todoOf = (came: { k: string; t: string }[]) => came.filter((c) => c.k === 'you').map((c) => c.t.replace(/[.\s]+$/, '')).join('. ')
const linksOf = (o: Want, n: DeckNode, list: Loose[]) => list.map((l) => ({ to: o.past?.[Number(l?.to) - 1] ?? '', how: text(l?.how, 60) })).filter((l) => l.to && l.to !== n.id && l.to !== n.of)

/** One whole line of an answer in cards. */
function line(w: Writing, x: Loose): boolean {
  const { n, o } = w
  if (x.stage && typeof x.stage === 'object') x = { ...(x.stage as Loose), ...x }
  if (typeof x.kick === 'string' && x.kick.trim() && typeof x.gist !== 'string') {
    w.early = { kick: Deck.print(x.kick) }
    if (x.for) tellReader(w, x.for)
    return true
  }
  if (o.strip && n.world && typeof x.title === 'string' && !x.a && !x.gist && x.rule == null) {
    n.world.title = text(x.title, 70) || n.world.title
    if (x.for && !o.whom) tellReader(w, x.for)
    named(w)
    return true
  }
  if (x.key && typeof x.key === 'object' && !x.a) { open(w).key = keyOfStage(x.key); return true }
  if (typeof x.gist === 'string') {
    const came = Stage.cameOf(x.came), todo = todoOf(came), links = linksOf(o, n, Array.isArray(x.links) ? (x.links as Loose[]) : [])
    if (!head(w, { ...(x.kick ? { kick: x.kick } : {}), title: x.title, gist: Deck.print(x.gist), todo, links, stage: { came, words: x.words, offer: x.offer } })) return false
    if (x.for && !o.whom) tellReader(w, x.for)
    named(w)
    if (!o.page || x.goal || x.now) w.heard({ goal: x.goal, now: x.now, todo })
    return true
  }
  if (card(w, x)) return true
  if (typeof x.rule !== 'string' && !Array.isArray(x.next)) return false
  ending(w, x)
  return true
}

/** One card, one depth of a card, or one step of a case that runs. */
export function card(w: Writing, x: Loose): boolean {
  const { o } = w, { job } = o, made = (o.made ??= [])
  if (typeof x.level === 'string' && x.card != null) {
    const c = (job?.level ? job.cards ?? [] : made)[Number(x.card) - 1]
    return !!c && Deck.level(c, x.level as DeckCard['base'], x, blockOf)
  }
  if (Array.isArray(x.parts) && !x.block) x = { ...x, a: 'how', block: 'run', h: runName(x) }
  if (typeof x.a === 'string' || typeof x.block === 'string') {
    const st = open(w)
    if (st.cards.length >= MOST + (o.grows ? 1 : 0)) return true
    const c = cardFrom(o, x), grown = o.grows
    o.grows = null
    if (!c) { if (grown) st.cards = st.cards.filter((y) => y !== grown); return true }
    if (job) { if (!job.quiet) c.a = job.wish ? 'own' : job.a ?? c.a; job.got = (job.got ?? 0) + 1 }
    st.base ||= c.base
    if (grown) { made.push(Object.assign(grown, c, { id: grown.id, grows: '' })); return true }
    made.push(c)
    Deck.place(st.cards, c)
    if (job) job.first ??= c.id
    return true
  }
  const b = made.at(-1)?.lv[made.at(-1)!.base]?.b
  if (!Array.isArray(x.do) || b?.block !== 'run') return false
  const said = typeof x.say === 'string' ? sentences(x.say) : []
  const step = stepOf({ title: x.h, lines: (said.length ? said : [x.h]).map((t) => ({ t })), q: x.q, at: x.c, by: x.by, code: Stage.real(x.code, w.source),
    in: x.in, when: x.at, guess: x.guess })
  if (step) (b.steps as object[]).push({ ...step, do: Stage.doing(x.do, b) })
  return !!step
}
const ownOf = (o: Want) => (o.job?.quiet ? '' : o.job?.wish ?? '')
const cardFrom = (o: Want, x: Loose) => Deck.card({ ...x, re: o.job?.re ?? '', own: ownOf(o), id: '' }, blockOf, o.depth || 'mid', newId('c'))

/* a card is on the screen from its headline on and grows there. A form that says something only as a whole is announced and comes in one piece */
const FORM: Record<string, string> = { sheet: 'terms', compare: 'table', asked: 'asked', do: 'steps', source: 'source', try: 'sim' }
export function growing(w: Writing, tail: string): boolean {
  const { n, o } = w, { job } = o, x = n.world || w.early.kick || o.page ? Deck.half(tail) : null
  if (!x) return false
  if (!n.world && typeof x.kick === 'string' && typeof x.gist !== 'string') { if (w.early.kick === Deck.print(x.kick)) return false; w.early = { kick: Deck.print(x.kick) }; return true }
  if (!n.world) { if (typeof x.title !== 'string' || typeof x.gist !== 'string' || !head(w, x)) return false; named(w); return true }
  if (x.card != null || x.level || job?.level || x.block === 'run' || Array.isArray(x.parts) || typeof x.a !== 'string' || typeof x.h !== 'string' || !x.h.trim()) return false
  let soon = ''
  if (typeof x.block === 'string' && !(Deck.GROW.has(x.block) && blockOf(x))) { soon = x.block; delete x.block } else if (!x.block) soon = FORM[x.a] ?? 'pair'
  const st = cardsOf(n), c = st.cards.length < MOST ? cardFrom(o, x) : null, key = c && JSON.stringify([c.lv, soon])
  if (!c || !key || key === o.grewKey) return false
  o.grewKey = key
  c.grows = soon || 'on'
  if (job && !job.quiet) c.a = job.wish ? 'own' : job.a ?? c.a
  if (o.grows) Object.assign(o.grows, c, { id: o.grows.id })
  else { o.grows = c; Deck.place(st.cards, c); if (job) job.first ??= c.id }
  return true
}
/** What was only begun goes. */
export function grown({ n, o }: Writing): void {
  if (o.grows && isDeck(n)) cardsOf(n).cards = cardsOf(n).cards.filter((c) => c !== o.grows)
  o.grows = null
}

/** Cards, all that there is of them so far. */
export function takeCards(w: Writing, s: string): boolean {
  const r = objectsIn(s, w.seen)
  w.seen = r.end
  let got = false
  for (const x of r.out) got = line(w, x) || got
  return growing(w, s.slice(w.seen)) || got
}

/** A lesson comes as a page with chapters. */
export function takeLesson(w: Writing, s: string, end: boolean): boolean {
  const { n, o } = w, x = Deck.lesson(s, end)
  if (x.aim && !o.whom) tellReader(w, x.aim)
  if (!x.kick) return false
  let got = false
  if (!n.world) {
    if (!x.gist && !x.ready) { if (w.early.kick) return false; w.early = { kick: x.kick }; return true }
    if (!head(w, { kick: Deck.print(x.kick), gist: Deck.print(x.gist || x.kick), title: o.q ? short(o.q, 60) : n.title })) return false
    got = true
  } else if (x.gist && n.world.gist !== Deck.print(x.gist).slice(0, 700)) { n.world.gist = Deck.print(x.gist).slice(0, 700); got = true }
  const { story } = x
  if (story?.whole && !o.told && (story.say || story.items.length)) {
    o.told = true
    const say = [story.say, story.items.map((i) => `- **${i.n}**: ${i.is}`).join('\n')].filter(Boolean).join('\n\n')
    const c = Deck.card({ a: 'known', rich: true, story: true, h: dw('storyH'), say, pic: story.pic, id: '' }, blockOf, o.depth || 'mid', newId('c'))
    if (c) { cardsOf(n).cards.unshift(c); got = true }
  }
  got = takeChapters(w, x.cards) || got
  if (!x.tail || o.ended) return got
  o.ended = true
  tail(w, x.tail)
  return true
}
function tail(w: Writing, e: Loose): void {
  const { n, o } = w, st = cardsOf(n), quiz = e.quiz as Loose | undefined
  const q = quiz && Deck.card({ a: 'check', block: 'quiz', h: dw('quizH'), ask: quiz.ask, options: quiz.options, id: '' }, blockOf, o.depth || 'mid', newId('c'))
  if (q) st.cards.push(q)
  st.words = Stage.wordsOf(e.words)
  ending(w, e)
  dgTail(n, e, o)
  const title = text(e.title, 70)
  if (title) { (n.world as World).title = title; named(w) }
}

/** The chapters that have come so far, each in its place: those of the lesson itself, or those that somebody has asked for at one of them. */
export function takeChapters({ n, o }: Writing, list: ReturnType<typeof Deck.lesson>['cards']): boolean {
  const st = cardsOf(n), { job } = o, mine = (o.chapters ??= [])
  let news = false
  list.slice(0, 24).forEach((x, i) => {
    const k = [x.h, x.say, x.draw, x.whole, x.pic || x.b ? 1 : x.inking ? 2 : 0].join('|'), was = mine[i] as (typeof mine)[number] | undefined
    if (was?.k === k) return
    const c = Deck.card({ a: 'core', rich: true, h: x.h, say: x.say, draw: x.draw, pic: x.pic, b: x.b, re: job?.re ?? '', own: ownOf(o), id: '' }, blockOf, o.depth || 'mid', newId('c'))
    if (!c) return
    c.grows = x.whole ? '' : 'on'
    if (x.inking) c.inking = true
    news = true
    if (was) { Object.assign(was.c, { lv: c.lv, draw: c.draw, grows: c.grows, inking: c.inking }, c.pic && !was.c.pic ? { pic: c.pic } : {}); was.k = k; return }
    mine.push({ k, c })
    st.base ||= c.base
    Deck.place(st.cards, c)
    if (job) { job.first ??= c.id; job.got = (job.got ?? 0) + 1 }
  })
  return news
}

/** Numbers that only make a case run are named on the last card, so that nobody takes them for facts. */
export function nameMade({ n, source }: Writing): void {
  const runs = cardsOf(n).cards.map((c) => c.lv[c.base]?.b).filter((b): b is Block => b?.block === 'run')
  const said = runs.flatMap((b) => [
    ...(b.cases as { l: string; end: string }[]).flatMap((c) => [c.l, c.end]),
    ...(b.steps as { when: string; title: string; lines: { t: string }[]; do: { t?: string }[] }[]).flatMap((s) => [s.when, s.title, ...s.lines.map((l) => l.t), ...s.do.map((d) => d.t ?? '')]),
  ])
  cardsOf(n).made = Stage.strange(said, source).slice(0, 6)
}
