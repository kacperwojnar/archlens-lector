import {
  askPrompt, boardAgain, brLesson, chatPrompt, codeLinePrompt, codePrompt, diffPrompt, diffSlides, fragPrompt, fromRef, growPrompt, isDiff, LEN, lenNow, lineJ, lineSlides,
  MAXSRC, mdSlidesPrompt, mdSlideText, norm, shortPrompt, zoomPrompt, type Step,
} from 'lector:slides'
import { br, BRKEYS, BRTURN, brClean, brStepOf, md, mdCard, mdCome, mdDeal, mdDealSlidesAsk, type Deal, type Turn } from 'lector:texts'
import { Aim } from '../../shared/engines'
import { go, place } from '../../shared/navigation'
import { settings } from '../../shared/settings/settings'
import { textsNow } from '../../shared/texts'
import { why } from '../../shared/texts/errors'
import { note } from '../../shared/ui/toast'
import { short } from '../../shared/words'
import type { From, Lesson, LessonNode, Plan, Slide } from '../../shared/lesson/types'
import type { CodeWish } from '../../shared/lesson/ports'
import { direct, plansOf } from './direct'
import { lessonOf, newId, saveLesson, shortId } from './keep'
import { askAI } from './model'
import { enter, leave, overtake, playFrom, saveIfWhole, show, stand } from './player'
import { changed, growing, job, nodeNow, open, play, type Before, type Job } from './state'
import { LESSONS } from './texts'
import { eyesOf, forgetError, grow, lastError, noteError, type Grow } from './write'

/* What the model is asked for: a whole lesson, a branch, one more slide, or something put right after a remark. */
export interface Begin {
  id?: string; lang?: 'pl' | 'en'; source?: string; mode?: string; focus?: string; projectId?: string; from?: From; crew?: boolean; brief?: object | null; src?: string
  /** the model names it */
  naming?: boolean; inbox?: string; short?: { focus: string; material: string }
  done?: (t: Lesson) => void
}
/** The question for the slides; it is asked twice, first for their plan and then for the slides of this plan. */
type Prompt = (lang: string, t: Lesson, stop: AbortSignal) => ((b: Step) => string) | Promise<(b: Step) => string>
const level = () => String(settings.get().level)
const quiet = { playing: false, paused: false, phase: 'idle' } as const
const endJob = (stop: AbortController) => { if (job.get()?.stop === stop) job.set(null) }

/** The slides in two steps: their plan, and then what stands on them. A remark about the plan, as long as they are being made, begins both again. */
async function compose(t: Lesson, node: LessonNode, make: (b: Step) => string, words: string, o: Grow): Promise<void> {
  let remark: string | null = ''
  while (remark !== null && !o.stop.aborted) {
    const round = new AbortController(), end = () => round.abort(), old = node.board, said: string = remark
    remark = null
    o.stop.addEventListener('abort', end)
    job.set({ ...job.get()!, replan: (q) => { remark = q; round.abort() } })
    if (node.slides.length) { node.slides = []; show(0, { waiting: true, playing: true, phase: 'idle' }) }
    growing.add(node)
    const board = await direct(t, node, make('plan') + (said && old ? boardAgain(old, said) : '') + words, { ...o, stop: round.signal })
    if (!round.signal.aborted) await grow(t, node, make(board) + words, { ...o, stop: round.signal, board })
    o.stop.removeEventListener('abort', end)
  }
}

export async function begin(topic: string, promptOf: Prompt, o: Begin = {}): Promise<void> {
  const old = job.get(), last = open()
  const before: Before = old?.kind === 'lesson' && old.before ? old.before : { place: place.get(), lesson: last && !growing.has(last.nodes[last.rootId]) ? last : null,
    at: last?.at ?? '', slide: play.get().slide }
  old?.stop.abort()
  const lang = o.lang ?? settings.get().lang, root = { id: 'root', parent: null, title: topic, kind: 'root', from: -1, at: Date.now(), slides: [],
    ...(o.brief ? { brief: o.brief } : {}) }
  const t = lessonOf({ id: o.id ?? newId(), topic, lang, source: o.source, mode: o.mode, focus: o.focus, projectId: o.projectId, from: o.from, crew: o.crew, rootId: 'root',
    nodes: { root } })!, node = t.nodes.root
  const stop = new AbortController()
  forgetError()
  stand(t)
  growing.add(node)
  changed({ playing: true, waiting: true })
  job.set({ kind: 'lesson', title: topic, stop, t, node, before, inbox: o.inbox })
  go({ v: 'slides', d: t.id })
  if (o.short) void sayFirst(t, o.short, stop.signal)
  let make: ((b: Step) => string) | null = null
  try { make = await promptOf(lang, t, stop.signal) } catch (e) { if (!stop.signal.aborted) noteError(e) }
  if (stop.signal.aborted) return
  const { look, words } = eyesOf(t), asked = t.source ? '' : t.topic, plan = (p: Plan) => { if (o.naming && p.title) { t.topic = p.title; node.title = p.title } }
  if (make) await compose(t, node, make, words, { stop: stop.signal, look, asked, src: o.src, plan })
  else growing.delete(node)
  endJob(stop)
  if (stop.signal.aborted) return
  if (node.slides.length) {
    if (o.done) o.done(t); else saveLesson(t)
    if (open() === t && play.get().waiting && !play.get().plan && t.at === t.rootId) changed({ waiting: false, playing: false })
    changed()
  } else if (open() === t) changed({ playing: false, waiting: false, message: { title: textsNow(LESSONS).failed, about: lastError || textsNow(LESSONS).badFormat } })
}

/** A lesson needs a while to begin; whoever asked on the map of archlens reads a short answer after a few seconds. */
async function sayFirst(t: Lesson, x: { focus: string; material: string }, signal: AbortSignal): Promise<void> {
  if (!x.focus || !x.material) return
  try {
    const text = (await askAI(t, shortPrompt(t, x), { kind: 'ask', signal })).replace(/[*`#]/g, '').replace(/\s+/g, ' ').trim()
    if (text) { t.short = text.slice(0, 420); changed() }
  } catch { /* the lesson itself says what went wrong */ }
}

/** Stops what is being made. keep: the slides that are there stay. */
export function stopJob(keep = false): Job | null {
  const j = job.get(), t = textsNow(LESSONS)
  if (!j) return null
  job.set(null)
  j.keep = keep
  j.stop.abort()
  overtake()
  if (j.kind !== 'lesson') return j
  if (j.node) growing.delete(j.node)
  if (keep && j.node?.slides.length) { saveLesson(j.t); changed({ ...quiet, waiting: false }); note(t.kept); return j }
  const { before } = j
  if (before?.lesson) { stand(before.lesson); before.lesson.at = before.lesson.nodes[before.at] ? before.at : before.lesson.rootId; show(before.slide) } else changed({ ...quiet,
    lesson: null, waiting: false })
  if (before?.place?.v !== 'slides' || before.lesson) go(before?.place ?? { v: 'chats' }, true); else go({ v: 'chats' }, true)
  note(t.cancelled)
  return j
}

/* ---- where a lesson begins ---- */
export function lessonOn(topic: string, brief?: object | null): void {
  const q = topic.trim(), b = brClean(brief)
  if (!q) { go({ v: 'new' }); return }
  const n = b?.plan ? Math.min(14, b.plan.length + 1) : b?.len ? { short: 5, mid: LEN, long: 12 }[b.len as 'mid'] : lenNow()
  void begin(q, (lang) => (s) => brLesson(q, n, lang, b, s), { brief: b })
}
export function nameOfCode(source: string, focus: string): string {
  const t = textsNow(LESSONS), files = [...source.matchAll(/^\/\/ File: (.+)$/gm)].map((m) => m[1].trim())
  if (focus) return focus.slice(0, 70)
  if (files.length) return t.codeOf(files.slice(0, 3).join(', ') + (files.length > 3 ? ' …' : ''))
  const first = (source.split('\n').find((l) => l.trim()) ?? '').replace(/^[-+]\s+/, '').trim()
  return t.codeOf(first.length > 50 ? `${first.slice(0, 48)}…` : first)
}
export function codeLesson({ source: given, focus = '', title = '', mode: wish = 'line', projectId }: CodeWish): void {
  const source = given.slice(0, MAXSRC), mode = isDiff(source) ? 'diff' : wish
  const n = mode === 'line' ? lineSlides(source) : mode === 'skim' ? 3 : mode === 'diff' ? diffSlides(source) : lenNow(),
    of = mode === 'line' ? codeLinePrompt : mode === 'diff' ? diffPrompt : codePrompt
  void begin(title || nameOfCode(source, focus), (lang) => (s) => of(source, focus, n, lang, level(), mode === 'skim', s), { source, mode, focus, projectId, naming: !title })
}
/** What was sent from another chat, or from the map of archlens. */
export function sentLesson(x: { id: string; title: string; material: string; focus: string; lang: 'pl' | 'en'; pack?: boolean }): void {
  void begin(x.title, (lang, t) => { if (x.pack) t.fromMap = true; return (s) => chatPrompt(x, lenNow(), lang, level(), s) }, { source: x.material, id: `inbox-${x.id}`, lang: x.lang,
    inbox: x.id, ...(x.pack ? { short: x } : {}) })
}

/* ---- what grows from a slide ---- */
export interface Lies { near?: { x: number; y: number }; joins?: string[] }
type Kind = 'zoom' | 'question' | 'fragq'
export async function branch(kind: Kind, wish: string, frag = '', lies: Lies = {}): Promise<void> {
  const t = open(), at = nodeNow(), slide = play.get().slide, s = at?.slides[slide], text = wish.replace(/\s+/g, ' ').trim().slice(0, kind === 'zoom' ? 300 : 500),
    words = textsNow(LESSONS)
  if (play.get().asking || !t || !at || !s || !text) return
  const node: LessonNode = {
    id: shortId(), parent: at.id, title: short(text, 60), label: text, frag: frag.replace(/\s+/g, ' ').trim().slice(0, 300), kick: '', named: 0, guess: '', explained: 0,
      kind: kind === 'zoom' ? 'zoom' : 'question', from: slide, at: Date.now(), slides: [], ...lies,
  }
  overtake()
  t.nodes[node.id] = node
  changed({ ...quiet, asking: true, head: kind === 'zoom' ? words.deeper(text) : words.answers(text) })
  const stop = new AbortController(), prompt = kind === 'zoom' ? zoomPrompt(text, s) : kind === 'fragq' ? fragPrompt(node.frag, text, s) : growPrompt(text), { look,
    words: more } = eyesOf(t, true)
  const j: Job = { kind: 'branch', title: short(text, 80), stop, t, node }
  job.set(j)
  await grow(t, node, prompt + more, {
    stop: stop.signal, look, asked: kind === 'zoom' ? '' : text, enter: () => enter(node),
    placed: kind !== 'question' ? undefined : ({ parent, title }) => {
      if (t.nodes[parent] && parent !== node.id) { if (parent !== at.id) node.from = -1; node.parent = parent }
      if (typeof title === 'string' && title.trim()) { node.title = title.trim().replace(/[?.]+$/, '').slice(0, 60); node.named = 1 }
    },
  })
  const kept = !!j.keep || !stop.signal.aborted
  endJob(stop)
  if (node.slides.length && kept) saveIfWhole(t)
  else { delete t.nodes[node.id]; leave(node, at.id, slide); note(stop.signal.aborted ? words.cancelled : lastError || words.badFormat) }
  changed({ asking: false, head: '' })
}

const slidesIn = (text: string, t: Lesson): Slide[] => text.split('\n').flatMap((l) => { const s = norm(lineJ(l)); if (s?.ref && !s.code0) fromRef(s, t.source); return s ? [s] : [] })
/** One more slide after this one, or this one written again: what is common to both. */
async function writeSlides(title: string, promptOf: (s: Slide, t: Lesson) => string, asked: string, take: (all: Slide[], s: Slide, node: LessonNode) => number): Promise<void> {
  const t = open(), node = nodeNow(), s = node?.slides[play.get().slide]
  if (play.get().asking || !t || !node || !s) return
  overtake()
  changed({ ...quiet, asking: true, head: title })
  const stop = new AbortController(), here = () => open() === t && t.at === node.id, eyes = asked ? eyesOf(t, true) : { words: '' }
  job.set({ kind: 'extra', title, stop, t })
  try {
    const text = await askAI(t, promptOf(s, t) + eyes.words, { signal: stop.signal, look: 'look' in eyes ? eyes.look : undefined, asked })
    const at = take(slidesIn(text, t), s, node)
    saveIfWhole(t)
    if (here()) { changed({ playing: true }); void playFrom(at) }
  } catch (e) {
    note(stop.signal.aborted ? textsNow(LESSONS).cancelled : why(e))
    if (here()) show(play.get().slide)
  }
  endJob(stop)
  changed({ asking: false, head: '' })
}
const WISH = { simpler: 'Explain this again, much simpler, with an everyday analogy.',
  example: 'Give one more concrete, realistic example of this idea, from the field and in the language of this lesson.' }
export function oneMore(kind: keyof typeof WISH): Promise<void> {
  const t = textsNow(LESSONS)
  return writeSlides(t.answers(t[kind]), (s) => askPrompt(WISH[kind], s), '', ([one], s, node) => {
    if (!one) throw new Error(t.badFormat)
    one.extra = true
    const at = Math.max(node.slides.indexOf(s), 0) + 1
    node.slides.splice(at, 0, one)
    return at
  })
}

/* ---- put right after a remark ---- */
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const snap = (n: LessonNode) => copy({ world: null, slides: n.slides, title: n.title, note: '', at: Date.now() })
function keepBefore(n: LessonNode, old: ReturnType<typeof snap>, q: string, at = ''): void {
  n.was = [...(n.was ?? []), { ...old, note: q }].slice(-3)
  n.then = []
  n.notes = [...(n.notes ?? []), { t: q.slice(0, 600), p: at.slice(0, 120) }].slice(-10)
}
export function mendSlide(q: string): Promise<void> {
  const each = Aim.each(q), t = open()!
  return writeSlides(md('doing'), (s) => askPrompt(`This very slide is not right yet. They ${mdCard({ wish: q }, 'slide')}.${each ? '' : ' The title stays unless the remark is about it.'}`, s,
    each ? `${each.n || 'as many'} new slides, one for each thing,` : 'one new slide, or with one for each thing when the remark is about several that stand together on it,', true),
      `${t.topic}\n${q}`, (all, s, node) => {
    const l = mdCome(all, node.slides, s), i = node.slides.indexOf(s)
    if (!l.length || i < 0) throw new Error(md('none'))
    keepBefore(node, snap(node), q, s.title)
    l.forEach((x) => { if (s.msg && !x.msg?.length) x.msg = s.msg; if (s.extra) x.extra = true })
    node.slides.splice(i, 1, ...l)
    note(md('done'))
    return i
  })
}
/** What the remark comes to, before the slides are written again. It also changes for whom and how long they are. */
async function meant(t: Lesson, n: LessonNode, q: string, slides: Slide[], signal: AbortSignal): Promise<Deal | null> {
  const root = t.nodes[t.rootId]
  try {
    const deal = mdDeal(await askAI(t, mdDealSlidesAsk(t, n, q, slides.map(mdSlideText).join('\n\n'), root.brief ?? null), { signal }))
    if (deal) root.brief = brClean({ ...root.brief, ...(deal.who ? { who: deal.who } : {}), ...(deal.len ? { len: deal.len } : {}), ...(deal.goal ? { goal: deal.goal } : {}), plan: null, own: '' }) ?? undefined
    return deal
  } catch { return null } // they are written as the remark says it
}
/** All of them again, or only those after `from`. told: the remark in the words for the model. */
export async function mendSlides(q: string, from = 0, told = ''): Promise<void> {
  const t = open(), n = nodeNow(), at = play.get().slide
  if (!t || !n || play.get().asking) return
  const before = snap(n), slides = n.slides, old = n.board, kept = plansOf(slides.slice(0, from), old), { look, words } = eyesOf(t, true), stop = new AbortController()
  overtake()
  n.slides = slides.slice(0, from)
  n.board = null
  growing.add(n)
  show(from, { playing: true, paused: false, phase: 'idle', waiting: true, asking: true, message: { title: md('whole'), about: short(q, 140) } })
  const j: Job = { kind: 'branch', title: short(q, 80), stop, t, node: n }
  job.set(j)
  const deal = told ? null : await meant(t, n, q, slides, stop.signal)
  if (deal && open() === t && play.get().waiting) changed({ message: { title: md('whole'), about: deal.got } })
  const ask = (b: Step) => mdSlidesPrompt(t, n, told || q, from, deal, b), asked = `${t.topic}\n${q}`,
    board = stop.signal.aborted ? null : await direct(t, n, ask('plan') + (old && !from ? boardAgain(old, q) : '') + words, { stop: stop.signal, look, asked, kept })
  const ok = !stop.signal.aborted && await grow(t, n, ask(board) + words, { stop: stop.signal, look, asked, board })
  if (!ok) n.board = old
  endJob(stop)
  if (n.slides.length > from && (ok || j.keep)) { keepBefore(n, before, q); n.redone = Date.now(); saveIfWhole(t); note(md('done')) } else {
    n.slides = slides
    note(stop.signal.aborted ? textsNow(LESSONS).cancelled : lastError || textsNow(LESSONS).badFormat)
    if (open() === t && t.at === n.id) show(Math.min(at, slides.length - 1), { ...quiet, waiting: false })
  }
  changed({ asking: false })
}
/** The rest of the slides, another way; what has been watched stays. */
export function restOfSlides(k: Turn): void {
  const t = open(), n = nodeNow(), root = t?.nodes[t.rootId]
  if (!root || !n?.slides.length) return
  if (play.get().asking || growing.has(n)) { note(textsNow(LESSONS).waitOther); return }
  const was = (root.brief ?? {}) as { who?: string }, who = brStepOf(was.who ?? '', k)
  root.brief = brClean({ ...was, plan: null, ...(k === 'harder' || k === 'easier' ? { who } : {}), ...(k === 'prac' ? { goal: 'use' } : {}) })
  void mendSlides(br(k), play.get().slide + 1, `The rest: ${BRTURN[k](who)}.`)
}
export { BRKEYS }
/** The version before the last remark, or the one after it again. */
export function versionStep(to: -1 | 1): void {
  const t = open(), n = nodeNow(), from = to < 0 ? 'was' : 'then', other = to < 0 ? 'then' : 'was', x = n?.[from]?.at(-1)
  if (!t || !n || !x) return
  overtake()
  const now = { ...snap(n), note: x.note }
  n[from] = n[from]!.filter((y) => y !== x)
  n[other] = [...(n[other] ?? []), now].slice(-3)
  n.slides = lessonOf({ nodes: { a: { id: 'a', parent: null, slides: x.slides } }, rootId: 'a' })!.nodes.a.slides
  if (n.kind !== 'question' && x.title && n.parent != null) n.title = x.title
  n.redone = Date.now()
  saveLesson(t)
  show(Math.min(play.get().slide, n.slides.length - 1), quiet)
  note(md(to < 0 ? 'undone' : 'redone'))
}
