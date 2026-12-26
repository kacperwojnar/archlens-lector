import type { Spent } from '../../shared/api/usage'

/* What lector/days.py gives, and the map of a day as it lies in ~/.lector/days. */
export interface DayRow { day: string; talks: number; asked: number; from: string; to: string; projects: string[]; title?: string; gist?: string; made?: boolean }

export interface Talk {
  source: string
  id: string
  title?: string
  project?: string
  link?: string
  there?: string
  asked?: number
  turns?: number
  from?: string
  to?: string
  first?: string
  at?: string
  files?: string[]
  rough?: boolean
  bare?: boolean
  gone?: boolean
}

/** The message a thought rests on. */
export interface Ref { source: string; chat: string; id?: string; n?: number; role: string; at: string; q: string }

export type Part = 'done' | 'think' | 'open' | 'sum'
export interface DayThought { id: string; in: Part; k: string; h: string; say: string; from?: Ref[]; of?: string[] }
export interface DayLink { a: string; b: string; how: string }

export interface DayMap extends Spent {
  title: string
  gist: string
  thoughts: DayThought[]
  links: DayLink[]
  next: string[]
  at: Record<string, [number, number]>
  talks: Talk[]
  lang?: string
  made?: string
  by?: string
  out?: number
}

export interface DayView { day: string; talks: Talk[]; left: number; news: number; map: DayMap | null }
export interface Material { text: string; refs: Record<string, Ref>; talks: Talk[]; out: number }

export const sameTalk = (a: { source: string; id?: string; chat?: string }, b: { source: string; id?: string; chat?: string }): boolean =>
  a.source === b.source && (a.chat ?? a.id) === (b.chat ?? b.id)
