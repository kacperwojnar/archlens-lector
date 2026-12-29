/* A lesson: slides that a narrator tells, and the branches that have grown from them. The names are those of the saved files. */
export interface Line {
  t: string
  /** the part of the drawing and the bullet it is about, from 1; on a stage the number of its element */
  s: number
  k?: string; n?: string; c?: [number, number]; v?: Record<string, unknown>
  /** on a stage: the element, and which part of it, from 1 */
  e?: string; p?: number
}
export type At = [column: number, row: number, width: number, height: number]
export type Tone = 'card' | 'tint' | 'ink'
/** One element of a stage, made safe by deck/slidekit.js. What its tool holds lies beside these. */
export interface Piece { id: string; tool: string; at?: At; tone?: Tone; /** it comes when the narrator speaks about it */ when?: 'said'; [more: string]: unknown }
/** The plan of a set of slides, settled before a word of them is written (deck/board.js). */
export interface BoardSlide { s: string; title: string; why: string; n?: number[]; els: (Piece & { has: string })[] }
export interface Board { thread: string; look: string; slides: BoardSlide[] }
export interface Bet { q: string; options: string[]; answer: number; why: string }
export interface Check { q: string; a: string }
/** When a question comes back (FSRS). */
export interface Recall { s: number; d: number; due: number; last: number; reps: number; lapses: number }
export interface Slide {
  /** what stands on its stage. A slide without it is one of before: bullets, a drawing and a piece of code in fixed places */
  els?: Piece[]
  title: string; points: string[]; svg: string; lines: Line[]
  code: string; code0: number; file: string; ref: [number, number] | null
  next: string[]; bet: Bet | null; betDone: number; check: Check | null; pre: string; srs: Recall | null
  /** the word that joins it with the slide before */
  by: string; aha: boolean; extra: boolean; at: string
  /** the numbers of the messages it tells about */
  msg?: number[]
  checkNote?: string
  [more: string]: unknown
}
export type Ways = Partial<Record<'on' | 'deeper' | 'side', { q: string; why: string }>>
export interface LessonNode {
  id: string; parent: string | null; title: string; label: string; frag: string; kick: string; kind: 'root' | 'zoom' | 'question'
  named: number; guess: string; explained: number; from: number; at: number; slides: Slide[]
  xy?: [number, number] | null; near?: { x: number; y: number }; joins?: string[] | null; ways?: Ways; brief?: object | null
  /** the plan its slides were made from */
  board?: Board | null
  notes?: { t: string; p: string }[]; was?: Before[]; then?: Before[]; redone?: number
  /** what goes on before its first slide */
  wait?: { on: string; n: string | number; at: number }
  [more: string]: unknown
}
export interface Before { world: unknown; slides: Slide[]; title: string; note: string; at: number }
export interface Plan {
  title: string; kick: string; puzzle: string; goal: string; answer: string; does: string; problem: string; trace: string; junior: string; example: string
  patterns: string[]; ideas: string[]; terms: string[]; issues: string[]; left: Left[]
}
export interface Left { t: string; n: number[] }
/** Where slides come from that were made of a conversation or a day: the way back. */
export interface From {
  src: string; id: string; tree: string; node: string; at: { source: string; id: string } | null; q: string; parent: string
  turn: string; whole: number; title: string; made?: number
}
export interface Lesson {
  id: string; topic: string; lang: 'pl' | 'en'; source: string; mode: string; focus: string; projectId: string; plan: Plan | null; rootId: string
  nodes: Record<string, LessonNode>; tokens: number; usage: { inputTokens: number; outputTokens: number; cost: number } | null
  from?: From; left?: Left[]; crew?: boolean; sample?: boolean
  /** the steps that stand on the screen while it is prepared, a short answer that is there before the slides, and whether archlens has sent it */
  steps?: { k: string; t: string; on: 'on' | 'done' }[]; short?: string; fromMap?: boolean
  /** the branch that is open, and its slides */
  at: string; readonly slides: Slide[]
}

/** One part of what is to be told, with its number. */
export interface Said { n: number; text: string }
/** What slides are made of. Whoever has something to tell gathers it, and the lessons do the rest. */
export interface Material {
  title: string; q: string; /** what somebody typed, word for word */ asked: string
  src: string; topic: boolean; says: Said[]; told: string; turns: number; whole: boolean; turn: string; of: string; parent: string
  /** tells one state of a conversation from another, so that nothing is read twice */
  key: string
  day?: string; tree: { id: string } | null; brief?: object | null; facts: (() => Promise<string>) | null
  from: From
  /** filled in on the way */
  notes?: { n: number[]; w: number; k: string; t: string }[]; tail?: string; checked?: string
  /** they are ready: a branch where they came from can lead to them */
  ready?: (lesson: Lesson, kick: string) => void
}
