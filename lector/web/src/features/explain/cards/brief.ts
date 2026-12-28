import { BR, br, brClean, brKnow, brPlan, brPlanAsk, brWhom, type Brief, type Point } from 'lector:texts'
import { choose, settings } from '../../../shared/settings/settings'
import { connected } from '../../../shared/api'
import { lessons } from '../../../shared/lesson/ports'
import { createStore } from '../../../shared/store'
import { note } from '../../../shared/ui/toast'
import { answerOf } from '../../conversations'
import { isTopic, wholeFor } from '../facts'
import type { Session } from '../know'
import { askModel } from '../model'
import { session } from '../session'
import { CODE } from './ask'
import { objectsIn } from './lines'
import { explainCards, origin, viewOfTree } from './make'
import { nodeNow, speakOf } from './player'
import type { DeckNode, Want } from './types'

/* Before a lesson somebody can say whom it is for and what for, and settle its plan. All of it can be left alone. */
export interface Before {
  /** null: slides about a topic, which belong to no conversation */
  s: Session | null
  o: Want
  /** what they have chosen, and what the agent would take where they have not */
  b: Omit<Brief, 'plan'>
  got: { who?: string; goal?: string; kind?: string; field?: string }
  plan: Point[]
  /** somebody has worked on the plan, so nothing throws it away */
  touched: boolean
  busy: boolean
  failed: boolean
}
export const before = createStore<Before | null>(null)
const set = (more: Partial<Before>) => before.set((was) => was && { ...was, ...more })
let stop: AbortController | null = null
let soon: ReturnType<typeof setTimeout> | undefined

export function closeBefore(): void {
  clearTimeout(soon)
  stop?.abort()
  stop = null
  before.set(null)
}
/** What it is about, in a line. */
export function topicOf({ s, o }: Pick<Before, 's' | 'o'>): string {
  return o.q || o.frag || (o.node && (o.node.label || o.node.title)) || (o.turn ? answerOf(o.turn).replace(/[#*`>|]/g, '').trim() : '') || s?.chat.title || ''
}

export function openBefore(o: Want): void {
  const s = o.slides ? null : session.get(), n = o.node, st = n?.world?.stage
  if (!s && !o.slides) return
  closeBefore()
  const { plan, ...b } = n?.brief ?? {}
  const mine = n ? { ...b, who: st?.at ?? st?.who ?? b.who } : b
  before.set({ s, o, b: mine, got: st?.field ? { field: st.field } : {}, plan: (plan ?? []).map((x) => ({ ...x })), touched: false, busy: false, failed: false })
  if (!plan?.length) void makePlan()
}
export const changeLesson = (n: DeckNode): void => openBefore({ node: n })

export async function makePlan(): Promise<void> {
  const now = before.get()
  if (!now) return
  clearTimeout(soon)
  stop?.abort()
  const ac = (stop = new AbortController()), { s } = now
  const o: Want = { ...(s && now.o.node ? origin(s, now.o.node) : now.o), brief: brClean(now.b) ?? undefined, depth: now.b.who }
  set({ busy: true, failed: false, touched: false, plan: [] })
  let seen = 0
  const take = (text: string) => {
    const r = objectsIn(text, seen), plan: Point[] = [], more: Partial<Before> = {}
    seen = r.end
    for (const x of r.out) {
      if (x.for || x.kind || x.goal) more.got = { ...brWhom(x.for), kind: BR.kind.find((k) => k === x.kind), goal: BR.goal.find((k) => k === x.goal) }
      else plan.push(...brPlan([x]))
    }
    if (ac.signal.aborted || !(plan.length || more.got)) return
    set({ ...more, plan: [...before.get()!.plan, ...plan].slice(0, 9) })
  }
  try {
    if (!s) take(`${(await (await connected()).ask(brPlanAsk({}, o), { kind: 'ask', signal: ac.signal, onText: take })).text}\n`)
    else {
      speakOf(s, null, o.depth)
      const ask = brPlanAsk(viewOfTree(s), o)
      speakOf(s, nodeNow() ?? null)
      const prompt = ask.split(CODE).join(isTopic(s.turns) ? await wholeFor({ chat: s.chat, turns: s.turns, q: o.q ?? '' }) : '')
      take(`${await askModel(s, prompt, { kind: 'ask', signal: ac.signal, asked: topicOf(now), onText: take })}\n`)
    }
  } catch { /* the lesson can be started without a plan */ }
  if (ac.signal.aborted) return
  stop = null
  set({ busy: false, failed: !before.get()?.plan.length })
}

/** A choice makes the plan again, unless somebody has worked on it: then a button offers that. */
export function settle(k: 'who' | 'goal' | 'kind' | 'len', v: string): void {
  const now = before.get()
  if (!now) return
  set({ b: { ...now.b, [k]: now.b[k] === v ? undefined : v } })
  if (now.touched) return
  clearTimeout(soon)
  stop?.abort()
  set({ plan: [], busy: true })
  soon = setTimeout(() => void makePlan(), 700)
}
export const inOwnWords = (own: string): void => { const now = before.get(); if (now) set({ b: { ...now.b, own } }) }
export const editPlan = (change: (plan: Point[]) => Point[]): void => { const now = before.get(); if (now) set({ plan: change(now.plan), touched: true }) }

/** Writes the lesson: by the plan, or at once. */
export function begin(byPlan: boolean): void {
  const now = before.get()
  if (!now) return
  const { s, o, b, got } = now, brief = brClean({ ...b, plan: byPlan ? now.plan : null }) ?? {}
  closeBefore()
  if (o.slides) { if (b.who && got.field) brKnow(got.field, { who: b.who, by: true }); lessons.topic(o.q ?? '', brief); return }
  if (!s || session.get() !== s) return
  if (b.who && got.field) brKnow(got.field, { who: b.who, by: true })
  if (o.node) explainCards({ ...origin(s, o.node), node: o.node, refine: br('change'), brief, brow: true, lean: o.node.world?.stage?.lean ?? '' })
  else explainCards({ ...o, lean: 'learn', brief, now: true })
}
/** Lessons start at once from now on. */
export function neverAsk(): void {
  choose('before', false)
  note(br('nevered'))
  begin(false)
}

/** Slides about a typed topic, which stands alone. */
export function asksBefore(q: string): void {
  if (settings.get().before === false) lessons.topic(q); else openBefore({ q, slides: true, topic: true })
}
/** A lesson about something. Who has not said yet what they want is asked first. */
export function lesson(o: Want): void {
  if (settings.get().before !== false && !o.brief && !o.now) openBefore(o)
  else explainCards({ ...o, lean: 'learn' })
}
