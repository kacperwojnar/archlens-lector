/* The parts of lector/deck that this page calls (build/shared-files.ts). */
declare module 'archlens:plate' {
  export const Plate: {
    clean(x: unknown): object | null
    draw(box: HTMLElement, data: object, o: { lang: string; still: boolean; max?: number; cap?: boolean; fit?: number[]; w?: number }): void
    figure(name: string, words?: unknown, more?: string, used?: string[], idea?: string): string
    told(data: object): string
  }
}
declare module 'archlens:stage' {
  export interface Term { w: string; is: string }
  export interface Box { x: number; y: number; w: number; h: number }
  export const Stage: {
    clean(b: object, figure: (f: unknown, x: unknown) => string): { parts: { id: string; n: string; is: string; f: string; at: number[] }[];
      cases: { id: string; l: string; end: string }[]; knob: unknown } | null
    doing(list: unknown, b: object): object[]
    frames(b: object, steps: unknown): Frame[]
    fill(text: string, value: unknown): string
    real(code: unknown, source: string): string
    strange(texts: string[], source: string): string[]
    wordsOf(list: unknown): Term[]
    cameOf(list: unknown): { k: string; t: string; q: string }[]
    /** a way from one box to another around the others */
    route(a: Box, b: Box, others: Box[], w: number, h: number, shift?: number): [number, number][]
    finder(words: Term[]): (text: string) => { a: number; b: number; w: Term }[]
  }
  export interface Frame { s: Step; c: string; j: number; first?: boolean; same?: number }
  export interface Step { title: string; lines: { t: string; s?: number }[]; q: string; at: string; by: string; code: string;
    in: string[]; do: object[]; when: string; guess: boolean }
}
declare module 'lector:engine' {
  export type Depth = 'easy' | 'mid' | 'deep' | 'top'
  export interface Block { block: string; h?: string; from?: string; [more: string]: unknown }
  export interface Face { h: string; say: string; b: Block | null }
  export interface DeckCard {
    id: string; a: string; re: string; own: string; q: string; at: string; base: Depth; lv: Partial<Record<Depth, Face>>
    rich?: boolean; story?: boolean; draw?: string; pic?: object; svg?: string; seen?: string
    /** while it is being written: 'on', or the form that is coming */
    grows?: string; inking?: boolean; nopic?: boolean
  }
  export interface Offer { a: string; t: string }
  export interface Stop<F = unknown, J = unknown> { k: 'cover' | 'card' | 'scene' | 'wait' | 'end'; id: string; j: number; c?: DeckCard; f?: F; of?: number; job?: J }
  export interface Chapter { h: string; say: string; draw: string; pic?: object; inking?: boolean; whole: boolean }
  type Clean = (b: unknown) => Block | null
  export const Deck: {
    S(x: unknown, n: number): string
    DEPTHS: Depth[]
    ANGLES: Record<string, string>
    GROW: Set<string>
    form(b: unknown): Block | null
    card(x: object, block: Clean, depth: Depth, id: string): DeckCard | null
    at(c: DeckCard, depth: Depth): Face & { has: boolean; rich?: boolean }
    level(c: DeckCard, depth: Depth, x: object, block: Clean): boolean
    place(cards: DeckCard[], c: DeckCard): number
    offers(cards: DeckCard[], list: Offer[]): Offer[]
    offerOf(list: unknown): Offer[]
    stops<F, J>(o: { cards: DeckCard[]; depth: Depth; jobs: J[]; frames: (b: Block) => F[]; end: boolean }): Stop<F, J>[]
    find(list: Stop[], was: { id: string; j: number; next?: string } | null): number
    half(line: string): Record<string, unknown> | null
    lesson(text: string, done?: boolean): {
      kick: string; gist: string; ready: boolean; cards: Chapter[]; tail: Record<string, unknown> | null; aim: unknown
      story: { say: string; items: { n: string; is: string }[]; pic?: object; whole: boolean } | null
    }
    print(s: string): string
  }
}
declare module 'lector:forms' {
  import type { Block } from 'lector:engine'
  /** A form that is drawn into a section, which then can do some things itself. */
  export interface Drawn extends HTMLElement { go?: (j: number, move?: boolean) => void; pick?: (j: number) => void; say?: (j: number, value: unknown) => void; value?: () => unknown; again?: () => void; fs?: import('archlens:stage').Frame[] }
  export const DeckForms: { DRAW: Record<string, ((box: Drawn, b: Block) => void) | undefined>; WIDE: Set<string>; LOOK: Record<string, number> }
  export function dw(key: string, ...a: unknown[]): string
}
declare module 'lector:texts' {
  export function dkPrompt(t: object, node: object, o: object): string
  export function dkLessonPrompt(t: object, node: object, o: object): string
  export function dkLessonMore(t: object, node: object, o: object, job: object): string
  export function dkMorePrompt(t: object, node: object, o: object, job: object): string
  export function brTake(t: object, o: object): void
  export function brAsk(o: object): string
  export function brRoad(t: object, parent: object): string
  export function brWhom(x: unknown): { who?: string; field?: string; whom?: string }
  export function brWay(x: unknown): Partial<Record<'on' | 'deeper' | 'side', { q: string; why: string }>>
  export function brKnow(field: string, x: { who?: string; by?: boolean; read?: string }): void
  export function mdSaid(t: object, node: object, o: object): string
  export function mdEnd(o: object, part: string): string
  export function mdPart(o: object): string
  /** what is typed under an explanation: a question, or a remark that puts one place or all of it right */
  export type Aimed = 'ask' | 'piece' | 'whole'
  export function md(key: string, ...a: string[]): string
  export function mdGuess(q: string, spot: unknown, side: 'wo' | 'sl'): Aimed
  /** a remark about one place, what was said about it before, and what of an answer really is new there */
  export function mdCard(job: { wish: string; one?: boolean }, part: string): string
  export function mdNotes(node: object): string
  export function mdCome<T>(list: T[], all: object[], old: object): T[]
  export function mdTold(t: object, node: object, o: object): string
  /** what somebody settles before a lesson, and its plan */
  export interface Point { t: string; main?: boolean }
  export interface Brief { who?: import('lector:engine').Depth; goal?: string; kind?: string; len?: string; own?: string; plan?: Point[] }
  export type Turn = 'harder' | 'easier' | 'code' | 'less' | 'prac'
  export const BR: { who: string[]; goal: string[]; kind: string[]; len: string[] }
  export const BRKEYS: Turn[]
  export function br(key: string): string
  export function brLen(length: string): string
  export function brClean(b: object | null | undefined): Brief | null
  export function brPlan(list: unknown): Point[]
  export function brPlanAsk(t: object, o: object): string
  export function brRestAsk(t: object, node: object, o: object, k: Turn, kept: object[], rest: object[]): string
  export function brStepOf(depth: string, k: Turn): import('lector:engine').Depth
  export function brAgain(t: object, node: object, o: object): string
  export function brOf(node: object): Brief | null
  export function brNext(node: object): Brief | null
  export function brFields(): Record<string, { who?: string; by?: number; read?: string[] }>
  export function dgMark(box: HTMLElement): void
  /** a show of what matters most in a whole field, and the topics that lie further */
  export interface Topic { g: 'must' | 'may'; q: string; gain: string; why: string; min: number; know: string; mine: string }
  /** a page that was looked up; u is an http address, and c counts the chapters that rest on it */
  export interface Source { t: string; u: string; d: string; c: number[] }
  export interface Kept { map?: Topic[]; src?: Source[]; seen?: string; mem?: string }
  export function dg(key: string, ...a: unknown[]): string
  export function dgWide(q: string): boolean
  export function dgOn(o: object): boolean
  export function dgIs(node: object): boolean
  export function dgKept(stage: object): Kept
  export function dgTail(node: object, end: object, o: object): void
  export function dgSure(stage: object): string
  export function dgDate(day: string): string
  export function dgSame(topic: string): string
}
/** what a model is asked for a list of all of them and for an imagined place, and how both are read; out of the old page too */
declare module 'lector:ways' {
  export interface Wire { m: string; via?: string; by: { n: string; s: string }[] | null }
  export interface EachItem { n: string; path: string; line: number; s: string; of: string; ep: string[]; from: Wire[]; to: Wire[]
    does: string; owns: string; care: string; w?: string; f: string; facts: [string, string][] }
  export interface Every { kind: string; count: number; total: number; where: string; code: boolean; items: EachItem[]; is: Record<string, string>; odd: string[]; pic?: object }
  export interface Actor { r: string; a: string; f: string }
  export function evKind(kind: string, n: number): string
  export function everyOf(x: object): Every
  export function woTaught(x: object): Pick<EachItem, 'does' | 'owns' | 'care' | 'f' | 'facts'>
  export function woAllPrompt(t: object, node: object, o: object, found: object | null, from?: number, to?: number): string
  export function woPrompt(t: object, node: object, o: object): string
  /** remembers in the tree, and for the project, where the story takes place */
  export function woKeepPlace(t: object, world: object, o: object): void
  export function woFlipV<T>(v: T, cast: Actor[]): T
  export function castOf(x: unknown): Actor[]
}
/** the small moving pictures, read out of the old page (build/live.ts) */
declare module 'lector:live' {
  /** what a model wrote, made safe to draw; null when nothing can be drawn */
  export function liveOf(v: unknown): Record<string, unknown> | null
  export function plate(v: object, o: { inks: string[]; bleed?: boolean; lang?: string; own?: [string, string][]; res?: number }): string
  export function plateRes(box: HTMLElement): number
  export function flatLive(v: object): string
  export function skinRoot(root: ShadowRoot): void
  export function countUp(root: ShadowRoot): void
}
declare module 'lector:deck.css' {}
