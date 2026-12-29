import { liveOf } from 'lector:live'
import { Plate, Press } from '../../../shared/engines'
import { sentences } from '../cards/blocks'
import type { DeckNode } from '../cards/types'

/* The scenes of an imagined place. They lie in the tree in a form that never changes; here they are read with the same care as what a
   model has just written. */
type Loose = Record<string, unknown>
export interface Scene {
  title: string; lines: { t: string; v?: Loose }[]
  /** what it really means */
  points: string[]
  /** the same headline with the real names */
  real: string
  /** the words of the message, the code, the word that joins it with the scene before, the landmark and its figure */
  q: string; at: string; by: string; spot: string; f: string
  who: number[]; aha: boolean; plate?: object; pic: string; seen: string
}
const S = (x: unknown, n: number): string => (typeof x === 'string' ? x.trim().slice(0, n) : '')
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
const moving = (x: unknown): { v: Loose } | null => { const v = liveOf(x); return v && !v.svg ? { v } : null }
const figure = (x: unknown): string => { const f = S(x, 60); return f && (Press.has(f) ? f : Press.ICON[f] ?? '') }

function cleaned(x: Loose): Scene | null {
  const lines = (list(x.lines) as (Loose | null)[]).filter((l) => S(l?.t, 600)).slice(0, 14).map((l) => ({ t: S(l!.t, 600), ...moving(l!.v) }))
  if (typeof x.title !== 'string' || !lines.length) return null
  const plate = x.plate && typeof x.plate === 'object' ? Plate.clean(x.plate) : null, by = S(x.by, 20).toLowerCase()
  return {
    title: x.title.slice(0, 120), lines, points: list(x.points).filter((p): p is string => typeof p === 'string').slice(0, 6), real: S(x.real, 120), q: S(x.q, 400), at: S(x.at, 160),
    by: ['but', 'so', 'because', 'then'].includes(by) ? by : '', spot: S(x.spot, 40), f: figure(x.f), aha: x.aha === true, ...(plate ? { plate } : {}),
    who: list(x.who).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < 9).slice(0, 6), pic: typeof x.pic === 'string' ? x.pic.slice(0, 24000) : '', seen: S(x.seen, 300),
  }
}
const read = new WeakMap<object, Scene | null>()
const rawOf = (n: DeckNode): Loose[] => list(n.slides).filter((x): x is Loose => !!x && typeof x === 'object')
export function scenesOf(n: DeckNode): Scene[] {
  return rawOf(n).flatMap((x) => { if (!read.has(x)) read.set(x, cleaned(x)); return read.get(x) ?? [] })
}
/** The picture that was drawn for a scene is kept with it. */
export function keepPicture(n: DeckNode, i: number, pic: string, seen: string): void {
  const it = scenesOf(n)[i]
  n.slides = rawOf(n).map((x) => (it && read.get(x) === it ? { ...x, pic, seen } : x))
}

/** In the place of one scene come those that a remark has made of it. */
export function replaceScene(n: DeckNode, i: number, made: Loose[]): void {
  const it = scenesOf(n)[i]
  n.slides = rawOf(n).flatMap((x) => (it && read.get(x) === it ? made : [x]))
}
export const rawScene = (n: DeckNode, i: number): Loose | undefined => { const it = scenesOf(n)[i]; return rawOf(n).find((x) => it && read.get(x) === it) }

/** One line of a story, in the form in which the tree keeps it. */
export function sceneFrom(x: Loose): Loose | null {
  const told = (list(x.say) as (string | Loose | null)[]).map((l) => (typeof l === 'string' ? l : l?.t))
  const say = typeof x.say === 'string' ? sentences(x.say) : told.filter((t): t is string => typeof t === 'string' && !!t)
  if (!say.length || typeof x.h !== 'string') return null
  const words = say.map((t, i) => (i ? { t } : { t, v: x.v }))
  const it = cleaned({ ...x, title: x.h, points: x.r ? [String(x.r)] : [], lines: words, at: x.c, real: x.k, plate: x.pic, pic: '' })
  if (!it) return null
  const { pic, seen, lines, ...rest } = it
  return {
    ...rest, ...(pic ? { pic, seen } : {}), lines: lines.map((l) => ({ t: l.t, s: 0, ...(l.v ? { v: l.v } : {}) })), svg: '', code: '', code0: 0, file: '', ref: null, next: [], bet: null, betDone: 0,
    check: null, pre: '', srs: null, extra: false, zoom: '',
  }
}

/** The figure of the landmark at which a scene happens. */
export const spotFigure = (n: DeckNode, s: Scene): string => {
  const first = s.who.length ? n.world?.cast?.[s.who[0]] : undefined
  return s.f || (s.spot && Press.named(s.spot)) || first?.f || Press.pick(`${s.title} ${s.points.join(' ')}`, null, Press.hash(s.title))
}
