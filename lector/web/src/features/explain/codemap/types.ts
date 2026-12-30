import type { Turn } from '../../conversations'

/* The map of the code is archlens, opened by the local server on the repository in which the conversation works. An explanation on it is
   a drawing that an agent lays over the map and archlens checks against the code. */
export interface MapInfo {
  ok: boolean
  /** why there is none: gone, folder, git, parsers, archlens */
  why?: string
  key: string; name: string; scope: Record<string, string>; folder?: string; setup?: { state?: string; detail?: string }
}
export interface Spot { m?: string; t?: string; name: string; status?: string }
/** The places in the code that a message has changed, or speaks of. */
export interface Spots { places: Spot[]; outside: string[]; kind: string }
export interface Step { h: string; say?: string; r?: string; by?: string; aha?: boolean; v?: unknown; show?: string[] }
export interface Drawing {
  id?: string; title?: string; kick?: string; pull?: string; level?: string; summary?: string; next?: unknown; steps?: Step[]
  nodes: { id: string; cover?: unknown; [more: string]: unknown }[]; edges?: object[]
  [more: string]: unknown
}

/** What is asked for on the map. */
export interface Wish {
  turn?: Turn; frag?: string; q?: string; whole?: boolean; parent?: string | null
  /** the drawing on which the question was asked, and what was picked in it */
  start?: string; picks?: string[]
  again?: { title: string; level?: string }
}

/** The inside of the page of archlens, as far as it is spoken to from here. */
export interface Board {
  on(what: 'lens' | 'drawn', heard: (x: never) => unknown): void
  on(what: 'ask', heard: (q: string, o: { start?: string; picks?: string[] }) => unknown): void
  on(what: 'step', heard: (i: number) => unknown): void
  on(what: 'close' | 'lenses' | 'turned', heard: () => unknown): void
  places(list: Spot[]): void
  show(d: Drawing, o: { step: number; draft?: boolean }): Promise<unknown>
  close(told: boolean): void
  go(i: number, told: boolean): void
  reveal?(): void
  setLang?(lang: string): unknown
  open: unknown
  state: { step: number; drawings: Drawing[] }
}
export interface Archlens {
  ready: Promise<unknown>; laid: Promise<unknown>; board: Board
  load(scope: Record<string, string>): Promise<unknown>
  look(name?: string): unknown
  /** light, dark or auto: the program around the map */
  program?(theme: unknown): unknown
  select(id: string): unknown
}
