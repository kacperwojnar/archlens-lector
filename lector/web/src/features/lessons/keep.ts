import { cardDue, cleanPlan, norm, slLeft } from 'lector:slides'
import { brClean, brWay } from 'lector:texts'
import { connected } from '../../shared/api'
import type { Before, Lesson, LessonNode, Slide } from '../../shared/lesson/types'
import { textsNow } from '../../shared/texts'
import { why } from '../../shared/texts/errors'
import { newest, writeTree } from '../../shared/trees'
import { note } from '../../shared/ui/toast'
import { short } from '../../shared/words'
import { LESSONS } from './texts'

/* A lesson is a tree without a conversation. It is read with care, because an older page may have written it, and written in the same form as by the old page. */
type Loose = Record<string, unknown>
const S = (x: unknown, n = 1e6): string => (x == null ? '' : String(x)).slice(0, n), N = (x: unknown): number => Number(x) || 0
export const newId = (): string => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
export const shortId = (): string => `n${Math.random().toString(36).slice(2, 10)}`

const slidesOf = (x: unknown): Slide[] => (Array.isArray(x) ? x : []).map(norm).filter((s): s is Slide => !!s)
const versions = (x: unknown): Before[] => (Array.isArray(x) ? (x as Loose[]) : []).map((v) => ({ world: v.world ?? null, slides: slidesOf(v.slides), title: S(v.title, 120),
  note: S(v.note, 600), at: N(v.at) }))

function nodeOf(n: Loose, id: string): LessonNode {
  const kind = S(n.kind), xy = Array.isArray(n.xy) && n.xy.length === 2 && n.xy.every((v) => Number.isFinite(Number(v))) ? (n.xy.map(Number) as [number, number]) : null
  return {
    id, parent: n.parent == null ? null : S(n.parent), title: S(n.title, 120) || 'Branch', label: S(n.label, 500), frag: S(n.frag, 300), kick: S(n.kick, 200), named: N(n.named),
      guess: S(n.guess, 300), explained: N(n.explained),
    kind: kind === 'root' || kind === 'question' ? kind : 'zoom', from: Number.isFinite(Number(n.from)) && n.from != null ? Number(n.from) : -1, at: N(n.at),
      slides: slidesOf(n.slides), xy,
    joins: Array.isArray(n.joins) ? n.joins.map(String).slice(0, 2) : null, mark: n.mark === 'ok' || n.mark === 'back' ? n.mark : '',
    ...(n.brief ? { brief: brClean(n.brief as object) } : {}), ...(n.ways ? { ways: brWay(n.ways) } : {}), ...(n.was ? { was: versions(n.was) } : {}),
      ...(n.then ? { then: versions(n.then) } : {}),
    ...(Array.isArray(n.notes) ? { notes: (n.notes as Loose[]).filter((x) => x?.t).map((x) => ({ t: S(x.t, 600), p: S(x.p, 120) })).slice(-10) } : {}),
      ...(N(n.redone) ? { redone: N(n.redone) } : {}),
  }
}
/** Puts what was saved, or what is new, into the form that the player needs. null when there is no beginning. */
export function lessonOf(x: Loose): Lesson | null {
  const raw = (x.nodes ?? { root: { id: 'root', parent: null, kind: 'root', at: 0, slides: x.slides } }) as Record<string, Loose | null>, nodes: Record<string, LessonNode> = {},
    topic = S(x.topic)
  for (const [key, n] of Object.entries(raw)) if (n) { const id = S(n.id) || key; nodes[id] = nodeOf(n, id) }
  let rootId = S(x.rootId) || 'root'
  if (!nodes[rootId]) { const first = Object.values(nodes).find((n) => n.parent == null); if (!first) return null; rootId = first.id }
  Object.assign(nodes[rootId], { parent: null, kind: 'root', title: topic || nodes[rootId].title })
  for (const n of Object.values(nodes)) if (n.id !== rootId && !nodes[n.parent ?? '']) n.parent = rootId
  return {
    id: S(x.id), topic, lang: x.lang === 'pl' ? 'pl' : 'en', source: S(x.source), mode: S(x.mode), focus: S(x.focus), projectId: S(x.projectId),
      plan: x.plan ? cleanPlan(x.plan) : null, rootId, nodes, tokens: N(x.tokens),
    usage: x.usage ? { inputTokens: 0, outputTokens: 0, cost: 0, ...x.usage } : null, ...(x.from ? { from: x.from as Lesson['from'] } : {}),
      ...(x.left ? { left: slLeft(x.left) } : {}), ...(x.crew ? { crew: true } : {}), ...(x.sample ? { sample: true } : {}),
    at: rootId, get slides() { return this.nodes[this.at].slides },
  }
}

const named = (x: string) => x.split(/\s*[:–—(]\s*|\s-\s/)[0].trim()
export const termsOf = (t: Lesson): string[] => [...(t.plan?.terms ?? []), ...(t.plan?.patterns ?? [])].map(named).filter((x) => x.length > 2 && x.length < 32)
const all = (t: Lesson) => Object.values(t.nodes)
function thingsOf(t: Lesson): string[] {
  const places = all(t).flatMap((n) => n.slides.map((s) => s.at)).filter(Boolean).map((s) => s.split(/[\\/]/).pop()!.replace(/^(the|a|an) /i, '').trim())
  return [...new Set([...places, ...termsOf(t)])].slice(0, 40)
}
function nodeDoc(n: LessonNode): object {
  return {
    id: n.id, parent: n.parent, title: n.title, named: n.named || 0, label: n.label, frag: n.frag, guess: n.guess, explained: n.explained || 0, kind: n.kind, from: n.from,
      at: n.at || 0, turn: '', size: 0, upto: -1, uptoSize: 0, since: -1,
    mark: n.mark ?? '', lang: '', ...(n.kick ? { kick: n.kick } : {}), ...(n.xy ? { xy: n.xy } : {}), ...(n.joins ? { joins: n.joins } : {}), world: null, slides: n.slides,
    ...(n.brief ? { brief: n.brief } : {}), ...(n.ways ? { ways: n.ways } : {}), ...(n.was?.length ? { was: n.was } : {}), ...(n.then?.length ? { then: n.then } : {}),
      ...(n.notes?.length ? { notes: n.notes } : {}), ...(n.redone ? { redone: n.redone } : {}),
  }
}
/** What lies in the file. */
export function docOf(t: Lesson) {
  const checks = all(t).flatMap((n) => n.slides.filter((s) => s.check).map((s) => ({ s, n }))), p = t.plan
  return {
    id: t.id, topic: t.topic, lang: t.lang, source: t.source, mode: t.mode, focus: t.focus, projectId: t.projectId, plan: p, rootId: t.rootId, tokens: t.tokens, usage: t.usage,
      nodeCount: all(t).length,
    shape: all(t).map((n) => [n.id, n.parent, short(n.title, 60), n.kind, n.mark ?? '', n.at || 0, n.slides.length ? 1 : 0]), dues: checks.map(({ s, n }) => Math.round(cardDue(s,
      n))).slice(0, 800),
    mastery: [checks.filter(({ s }) => s.srs && s.srs.s >= 3).length, checks.length], chat: null, ...(t.from ? { from: t.from } : {}),
      ...(t.left?.length ? { left: t.left } : {}), ...(t.crew ? { crew: true } : {}),
    kick: short(p?.kick || p?.answer || p?.goal || '', 200), things: thingsOf(t), place: '', goal: '', now: '', todo: '', seen: -1, cast: [], updatedAt: new Date().toISOString(),
    nodes: Object.fromEntries(all(t).map((n) => [n.id, nodeDoc(n)])),
  }
}

let line: Promise<void> = Promise.resolve()
const heard = new Set<() => void>()
/** Whoever shows a list of lessons hears when one was written. */
export const onKept = (f: () => void): (() => void) => { heard.add(f); return () => heard.delete(f) }
export function saveLesson(t: Lesson | null): void {
  if (!t || t.sample) return
  line = line.then(async () => {
    try { await writeTree('trees', JSON.parse(JSON.stringify(docOf(t))) as ReturnType<typeof docOf>) } catch (e) { note(textsNow(LESSONS).notSaved(why(e))) }
    heard.forEach((f) => f())
  })
}
export const written = (): Promise<void> => line
export const told = (): void => heard.forEach((f) => f())

/** null when it is gone, or when it is the tree of a conversation. */
export async function loadLesson(id: string): Promise<Lesson | null> {
  await connected()
  await line
  const raw = await newest<Loose>(id).catch(() => undefined)
  return raw?.nodes && !raw.chat ? lessonOf({ ...raw, id }) : null
}
