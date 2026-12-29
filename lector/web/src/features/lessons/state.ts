import { place, type Place } from '../../shared/navigation'
import { createStore } from '../../shared/store'
import { cur, L, standAt } from '../../shared/lesson/open'
import type { Lesson, LessonNode } from '../../shared/lesson/types'

/* What is on the screen of a lesson. The lesson itself is one object that grows while the model writes; every change of it is said with `changed`. */
export type Phase = 'idle' | 'speak' | 'coach' | 'gap'
export interface Play {
  lesson: Lesson | null
  slide: number
  /** the sentence of the narrator that was reached, -1 before the first; lit: it is being said, so its part of the drawing stands out */
  line: number; from: number; lit: boolean
  playing: boolean; paused: boolean; phase: Phase
  /** all slides are watched, and the next one is still being written */
  waiting: boolean
  /** a branch or one more slide is being asked for */
  asking: boolean
  /** the map of the lesson instead of its slide, or the plan of its slides */
  map: boolean; plan: boolean
  /** the question on the sheet that covers the slide, and the one whose sheet has just been cut */
  veil: string; torn: string
  /** instead of a slide, and instead of what the narrator says */
  message: { title: string; about: string } | null; head: string
  /** goes up when something inside the lesson has changed */
  tick: number
}
export const play = createStore<Play>({
  lesson: null, slide: 0, line: -1, from: 0, lit: false, playing: false, paused: false, phase: 'idle', waiting: false, asking: false, map: false, plan: false, veil: '', torn: '', message: null, head: '', tick: 0,
})
export function changed(more: Partial<Play> = {}): void {
  play.set((was) => ({ ...was, ...more, tick: was.tick + 1 }))
  const now = play.get()
  if (now.lesson !== L || now.slide !== cur) standAt(now.lesson, now.slide)
}
export const open = (): Lesson | null => play.get().lesson
export const nodeNow = (): LessonNode | null => { const t = open(); return t ? t.nodes[t.at] : null }

/** The branches that are being written. */
export const growing = new Set<LessonNode>()

/** What is being made, so that it can be stopped. */
export interface Job {
  kind: 'lesson' | 'branch' | 'extra'; title: string; stop: AbortController; t: Lesson; node?: LessonNode; keep?: boolean
  /** what was open before, for the way back */
  before?: Before; inbox?: string
  /** while it is made: a remark about the plan, and all of it is settled again */
  replan?: (remark: string) => void
}
export interface Before { place: Place | null; lesson: Lesson | null; at: string; slide: number }
export const job = createStore<Job | null>(null)

const PLACES = ['chats', 'days', 'trees', 'new', 'atlas']
/** Where somebody was before the lesson: closing it leads there. */
export let room: Place = { v: 'chats' }
place.subscribe(() => { const at = place.get(); if (at && PLACES.includes(at.v)) room = at })
