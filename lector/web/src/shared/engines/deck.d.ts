/* What the files of lector/web/deck give to the rest of the page (build/shared-files.ts). */
declare module 'archlens:plate' {
  export const Plate: {
    clean(x: unknown): object | null
    draw(box: HTMLElement, data: object, o: { lang: string; still: boolean; max?: number; cap?: boolean; fit?: number[]; w?: number }): void
    figure(name: string, words?: unknown, more?: string, used?: string[], idea?: string): string
    told(data: object, lang?: string): string
  }
}
declare module 'archlens:strip' {
  export interface Panel { h: string; x: string; say: string; q: string; kind: string }
  export interface StripData { kind: 'strip'; who: { k: string; n: string }[]; n: number; panels: Panel[] }
  export const Strip: {
    /** into: leads to where more is told about one of them; has: about which there is more */
    draw(box: HTMLElement, data: object, o: {
      lang: string; open?: boolean; into?: (i: number) => void; has?: (i: number) => boolean; touch?: (i: number, on: boolean) => void; go?: ((i: number) => void) | null
    }): void
    words(data: object): string[]
    /** marks the quoted words in the conversation; `go` is told which number was pressed there */
    light(key: string, all: HTMLElement, first: HTMLElement | null, quotes: string[], go: (i: number) => void): Lights | null
    dim(key: string): void
  }
  export interface Lights { on(i: number, yes: boolean): void; has(i: number): boolean; see(i: number): void }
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
    in: string[]; do: object[]; when: string; guess: boolean
    /** of a walk: the words as they were written, and what waits behind a click */
    say?: string; more?: string }
}
/** code and a drawing that are taken apart one step at a time */
declare module 'lector:walk' {
  export interface Seen { seen: Set<string>; on: Set<string>; fresh: Set<string>; text: Record<string, string | string[]>; lines: [number, number] | null; born: boolean[] }
  export const Walk: { clean(b: object): object | null; at(b: object, j: number): Seen; frames(b: object): import('archlens:stage').Frame[]
    notes(b: object): string[]; tokens(line: string, lang: string): [string, string][] }
}
declare module 'lector:engine' {
  export type Depth = 'easy' | 'mid' | 'deep' | 'top'
  export interface Block { block: string; h?: string; from?: string; [more: string]: unknown }
  export interface Face { h: string; say: string; b: Block | null; /** what waits behind a click */ more?: string }
  export interface DeckCard {
    id: string; a: string; re: string; own: string; q: string; at: string; base: Depth; lv: Partial<Record<Depth, Face>>
    rich?: boolean; story?: boolean; draw?: string; pic?: object; svg?: string; seen?: string
    /** the number of the picture at the beginning of the page that it goes into */
    of?: number
    /** while it is being written: 'on', or the form that is coming */
    grows?: string; inking?: boolean; nopic?: boolean
  }
  export interface Offer { a: string; t: string }
  export interface Hook { t: string; f: string }
  export interface Stop<F = unknown, J = unknown> { k: 'cover' | 'card' | 'scene' | 'part' | 'wait' | 'end'; id: string; j: number; c?: DeckCard; f?: F; of?: number; job?: J }
  export interface Chapter { h: string; say: string; draw: string; pic?: object; /** a walk instead of a picture */ b?: object; inking?: boolean; whole: boolean }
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
    hook(x: unknown): Hook | null
  }
}
declare module 'lector:forms' {
  import type { Block } from 'lector:engine'
  /** A form that is drawn into a section, which then can do some things itself. */
  export interface Drawn extends HTMLElement { go?: (j: number, move?: boolean) => void;
    /** all of a walk at once, with the number of the step at each thing; or how it stands at one step */ whole?: (j?: number) => void;
    /** one step, with what comes later already in its place, pale */ ahead?: (j: number, move?: boolean) => void;
    pick?: (j: number) => void; say?: (j: number,
    value: unknown) => void; value?: () => unknown; again?: () => void; fs?: import('archlens:stage').Frame[] }
  export const DeckForms: { DRAW: Record<string, ((box: Drawn, b: Block) => void) | undefined>; WIDE: Set<string>; LOOK: Record<string, number>; over(b: Block): boolean }
  export function dw(key: string, ...a: unknown[]): string
}
declare module 'lector:texts' {
  export function dkPrompt(t: object, node: object, o: object): string
  export function dkForms(): string
  export function dkLessonPrompt(t: object, node: object, o: object): string
  export function dkLessonMore(t: object, node: object, o: object, job: object): string
  export function dkMorePrompt(t: object, node: object, o: object, job: object): string
  export function brTake(t: object, o: object): void
  export function brAsk(o: object): string
  export function brRoad(t: object, parent: object): string
  export function brWhom(x: unknown): { who?: string; field?: string; whom?: string; got?: string }
  export function brWay(x: unknown): Partial<Record<'on' | 'deeper' | 'side', { q: string; why: string }>>
  export function brKnow(field: string, x: { who?: string; by?: boolean; read?: string }): void
  export function mdSaid(t: object, node: object, o: object): string
  export function mdEnd(o: object, part: string): string
  export function mdPart(o: object): string
  /** what a remark comes to, settled before anything is written; the words for the model, what came back, and what it changes in the request */
  export interface Deal { got: string; who: string; lean: string | null; len: string; goal: string; must: string[]; drop: string[]; parts: string[] }
  export function mdDealAsk(t: object, node: object, o: object): string
  export function mdDealSlidesAsk(t: object, n: object, q: string, told: string, brief: object | null): string
  export function mdDeal(text: string): Deal | null
  export function mdSettle(o: object, deal: Deal | null): void
  export function mdCheckAsk(told: string, deal: Deal, remark: string): string
  export function mdLacks(text: string): { what: string; after: number }[]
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
  export const BRTURN: Record<Turn, (who: string) => string>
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
/** what a model is asked for a list of all of them and for an imagined place, and how both are read */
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
  /** the small moving pictures that a model may ask for */
  export const WOPIC: string
}
/** a fractal: one sentence that falls into a few parts, each of which falls into a few parts of its own */
declare module 'lector:fractal' {
  /** how many sizes there are at most */
  export const FRDEEP: number
  /** at: its address, "2.1" is the first part inside the second one. end: why there is nothing smaller in it */
  export interface Part { at: string; n: string; h: string; f: string; by: string; say: string; same: string; q: string; c: string; end: string }
  export interface Frac { rule: string; parts: Part[] }
  export function frOf(x: unknown): Frac
  export function frAdd(frac: Frac, x: object): boolean
  /** the parts of one thing; '' is the whole */
  export function frKids<T extends { at: string }>(parts: T[], at: string): T[]
  /** all of them: a thing, what is inside it, and then the next one */
  export function frWalk(parts: Part[], at?: string): Part[]
  export function frInside(frac: Frac, at: string, lines: object[]): Frac
  export function frAgain(frac: Frac, at: string, lines: object[]): Frac | null
  export function frPrompt(t: object, node: object, o: object): string
  export function frGrowPrompt(t: object, node: object, o: object, part: Part, told: string): string
  export function frMendPrompt(t: object, node: object, o: object, part: Part, told: string, wish: string): string
}
/** what a model is asked for a drawing on the map of the code */
declare module 'lector:codemap' {
  /** a step takes the figure of what it brings in */
  export function mapFigs(d: object): string[]
  /** a drawing as it is kept: without what archlens finds in the code again */
  export function mapKeep(d: object): object
  export function mapAsk(o: { turn?: { n: number }; q?: string; frag?: string; whole?: boolean; again?: { title: string; level?: string } }): string
}
/** which forms of the cards a short answer may take, and for what */
declare module 'lector:near' { export const NRMORE: Record<string, string[]> }
/** what a pasted text is */
declare module 'lector:new' {
  export type Kind = '' | 'talk' | 'code' | 'diff' | 'reply' | 'topic'
  export function nwKind(text: string): Kind
  export function tkParse(text: string): { id: string; n: number; role: 'user' | 'assistant'; text: string; tools: [] }[]
  export const NWEX: Record<'pl' | 'en', Record<'talk' | 'code' | 'diff' | 'topic', string>>
  /** words that mean "this project", and those that only look like it */
  export const NWPROJ: RegExp, NWNOT: RegExp
}
/** what a model is asked for slides and how a slide is read */
declare module 'lector:slides' {
  import type { Bet, Board, BoardSlide, Check, Left, Lesson, LessonNode, Material, Plan, Recall, Said, Slide } from '@lesson'
  type Raw = Record<string, unknown>
  interface Part { from: number; to: number; size: number; text: string[] }
  /** which end a question for slides has: 'plan' asks for the plan of the set, a plan for the slides that stand in it, nothing for slides without a plan */
  export type Step = 'plan' | Board | null
  type Source = (source: string, focus: string, n: number | string, lang: string, level: string, skim?: boolean, b?: Step) => string
  /** the plan of a set: one line of it, all of it, and what is added when somebody wants it different */
  export function boardSlide(line: unknown, numbers?: (v: unknown) => number[]): BoardSlide | null
  export function boardOf(x: unknown, numbers?: (v: unknown) => number[]): Board | null
  export function boardAgain(b: Board, remark: string): string
  export const SAMPLE_RAW: object
  export const LV: Record<string, string>, MAXSRC: number, LEN: number, lenNow: () => number, SLWHOLE: number, SLMAKE: RegExp
  export function gamesOn(): boolean
  export function lineSlides(source: string): number
  export function diffSlides(source: string): number
  export const codeLinePrompt: Source, codePrompt: Source, diffPrompt: Source
  export function chatPrompt(x: { title: string; material: string; focus: string }, n: number, lang: string, level: string, b?: Step): string
  /** the questions about the lesson that is open (shared/lesson/open.ts) */
  export function zoomPrompt(frag: string, s: Slide): string
  export function fragPrompt(frag: string, q: string, s: Slide): string
  export function growPrompt(q: string): string
  export function askPrompt(q: string, s: Slide, how?: string, mend?: boolean): string
  export function mdSlidesPrompt(t: Lesson, n: LessonNode, q: string, from: number, deal?: import('lector:texts').Deal | null, b?: Step): string
  export function brLesson(q: string, n: number, lang: string, brief: object | null, b?: Step): string
  /** plan: what was settled for this slide; what its line leaves out comes from there */
  export function norm(o: unknown, plan?: BoardSlide | null): Slide | null
  export function parse(line: string): Slide | null
  export function lineJ(line: string): Raw | null
  /** a slide that points at lines of the material gets exactly those */
  export function fromRef(s: Slide, source: string): void
  export function checkChangeSlide(s: Slide, before: Slide | undefined, source: string): void
  export function isDiff(source: unknown): boolean
  export function cleanPlan(p: unknown): Plan
  /** when a question comes back: grade 1 to 4, and the moment of the next time */
  export function fsrs(card: Recall | null, grade: number, now: number): Recall
  export function cardDue(s: Slide, n: LessonNode): number
  export function slSays(turns: object[]): Said[]
  export function slParts(list: Said[]): Part[]
  export function slSize(o: Material): number
  export function slCount(o: Material): number | string
  export function SLREAD(o: Material, p: Part, i: number, of: number): string
  export function SLCODE(o: Material, facts: string): string
  export function SLPLAN(o: Material, notes: string, n: number | string): string
  export function slWrite(o: Material, t: Lesson, lang: string, n: number | string, notes: string, plan: string, code: string, b?: Step): string
  export function slNums(v: unknown): number[]
  export function slLeft(v: unknown): Left[]
  /** whether a typed question asks for slides, and what it is about without those words */
  export function nrSlides(q: string): boolean
  export function slAsks(q: string): boolean
  export function slSubject(q: string): string
  export function mdSlideText(s: Slide, i: number): string
  export function gradePrompt(mode: string, d: { q: string; a?: string; key?: string; junior?: boolean }, answer: string, t: Lesson, lang: string): string
  export function titlesPrompt(t: Lesson, nodes: LessonNode[]): string
  export function shortPrompt(t: Lesson, x: { focus: string; material: string }): string
  export type { Bet, Check }
}
/** what a slide can be built of, and where it stands on the stage */
declare module 'lector:slidekit' {
  import type { At, Piece } from '@lesson'
  export interface GraphNode { id: string; n: string; t: string; f: string; k: string }
  export interface GraphWay { a: string; b: string; t: string; k: string }
  export interface Laid { box: At; w: number; h: number; nodes: (GraphNode & { x: number; y: number })[]; ways: (GraphWay & { d: string; x: number; y: number; back?: boolean })[] }
  export const SlideKit: {
    COLS: number; ROWS: number; NAMES: string[]
    /** what a tool of the short answers needs here: which pieces of it are one part, how many of them, or that its parts come one after another; null for our own */
    /** a tool of the short answers with the keys that kit.js knows */
    given(x: import('../lesson/types').Piece): object
    theirs(tool: string): { room: [number, number]; at?: string; q?: string; n?: number; steps?: boolean; whole?: boolean
      on?: string; of?: (x: object, i: number) => number } | null
    title(tool: string, lang: string): string
    best(tool: string): string
    room(tool: string): [number, number]
    /** it has no place of its own; it lies behind others */
    free(x: { tool: string }): boolean
    behind(x: { tool: string }): boolean
    /** the words of an element, one for each part */
    texts(x: Piece): string[]
    layout(g: { nodes: GraphNode[]; ways: GraphWay[] }, wide?: boolean): Laid
    tree(items: { p: string }[]): { n: string; deep: number; i: number }[]
  }
}
/** the small moving pictures */
declare module 'lector:live' {
  /** what a model wrote, made safe to draw; null when nothing can be drawn */
  export function liveOf(v: unknown): Record<string, unknown> | null
  export function plate(v: object, o: { inks?: string[]; bleed?: boolean; lang?: string; own?: [string, string][]; res?: number; salt?: number }): string
  /** ready scenes by name, and the forms that a picture can take, each with an example */
  export const PRESETS: Record<string, object>, PRESET_NAMES: string[], FORMS: [string, Record<string, unknown>][]
  export function presetTitle(name: string): string
  export const Plates: { KINDS: string[]; styles: number; draw(v: object,
    o: { how?: string; inks: string[]; still: boolean; res: number }): { k: { A: string; B: string }; svg: string } }
  export function engraving(words: string, o: { inks?: string[]; block?: boolean; w?: number; h?: number; size?: number; res?: number; still?: boolean }): string
  export const ICON_NAMES: Set<string>, ICONS: string, VCSS: string, PCSS: string, PLATECSS: string, LOADER: string, PURE: object
  export function plateRes(box: HTMLElement): number
  export function flatLive(v: object): string
  export function skinRoot(root: ShadowRoot): void
  export function countUp(root: ShadowRoot): void
}
declare module 'lector:deck.css' {}
/** what a model has drawn goes through this before it is shown (lector/vendor/dompurify) */
declare module 'lector:purify' {
  const DOMPurify: {
    sanitize(svg: string, rules: object): DocumentFragment
    addHook(name: 'uponSanitizeAttribute', heard: (node: Node, data: { attrName: string; attrValue: string; keepAttr: boolean }) => void): void
  }
  export default DOMPurify
}
