/* The parts of the shared files that this page calls. */
declare module 'archlens:press' {
  export const Press: {
    INK: Record<string, string>
    SETS: [string, string][]
    has(name: string): boolean
    fig(words: string, o?: { strict?: boolean; not?: string[] }): string
    hash(s: string): number
    named(words: string): string
    pick(words: string, not?: null, seed?: number): string
    ICON: Record<string, string>
    PLACE: Record<string, string>
    NAMES: string[]
    ART: Record<string, string[]>
    C: Record<string, string>
    css: string
    /** the inks as patterns for a drawing */
    defs(zoom: number, a: string, b: string): string
    /** prints a drawing in place */
    diagram(svg: SVGElement, how: { A: string; B: string; G?: string; seed?: number; frames: number }): void
    tile(ink: string): string
    ink(drawn: HTMLCanvasElement, colour: string, how: { scale: number; holes: number }): HTMLCanvasElement
    star(g: CanvasRenderingContext2D, x: number, y: number, r: number): void
    figure(name: string, x: number, y: number, size: number, how: { color: string; line: string; res: number; frames?: number; dur?: number }): string
  }
}
declare module 'archlens:prints' {}
declare module 'archlens:mind' {
  export interface Point { x: number; y: number }
  export interface Thought {
    id: string
    parent: string | null
    title: string
    kick?: string
    fig?: string
    note?: string
    hub?: boolean
    ghost?: boolean
    dim?: boolean
    mark?: string
    /** it is being written */
    gen?: boolean
    /** the word on the thread to its parent */
    via?: string
    /** where the slip stood from which it has grown */
    near?: Point | null
    when?: number
    words?: string
    xy?: Point | null
    stops?: { t: string; f: string }[]
    /** the question of a dashed slip */
    q?: string
  }
  export interface Thread { a: string; b: string; how: string; same?: boolean }
  export interface Tool { label: string; run: () => void; on?: boolean }
  export interface MindMap {
    set(data: { nodes: Thought[]; links: Thread[]; on: string }): void
    select(id: string): void
    focus?(id: string, zoom: number): void
    fit(): Promise<void>
    frame(ids: string[], over: { right?: number; bottom?: number }): Promise<void>
    key(e: KeyboardEvent): boolean
    forget(): void
    stop(): void
    destroy(): void
  }
  export const Mind: {
    shared(nodes: Thought[], things: (n: Thought) => string[], told: Thread[], most: number): Thread[]
    own(nodes: Thought[], pick: (n: Thought) => (string | undefined)[]): Thought[]
    mount(host: HTMLElement, o: {
      lang: () => string
      whole?: boolean
      inks?: () => string[]
      open: (id: string, stop: number | null) => void
      grow?: (slip: Thought, at: Point) => void
      tools?: (n: Thought) => Tool[]
      connect?: (a: string, b: string) => void
      placed?: (at: Record<string, Point>) => void
      moved?: (at: Record<string, Point>) => void
      speak?: (text: string, alive: () => boolean) => Promise<boolean>
      hush?: () => void
    }): MindMap
  }
}
declare module 'archlens:aim' {
  export const Aim: {
    norm(s: string): string
    /** whether each of several things is asked for by itself, and how many of them */
    each(q: string): { n?: number } | null
    read(q: string): { want: string; plain?: boolean; size: string; form?: string; as?: string; always?: boolean }
  }
}
declare module 'archlens:kit' {
  export interface KitHost { lang: string; fig?: (name: string, size: number) => HTMLElement | null; copy?: (text: string, button: HTMLElement) => void }
  export const Kit: {
    NAMES: string[]
    title(name: string, lang: string): string
    /** draws a tool into a box. What comes one after another can be moved from outside: `walk` */
    clean(x: object): object | null
    draw(host: HTMLElement, x: object, o?: KitHost): (HTMLElement & { walk?: { n: number; go(at: number): void; at(): number } }) | null
  }
}
declare module 'archlens:guide' {
  export type GuideTopic = 'pictures' | 'slides' | 'map' | 'cases'
  /** what of the settings is a text for the model */
  export interface Own { wish?: unknown; guides?: unknown; saved?: unknown }
  export interface Kept { n: string; wish: string; guides: Partial<Record<GuideTopic, string>> }
  export type More = Record<string, { is: string; of: Record<string, string> }>
  export const Guide: {
    TOPICS: GuideTopic[]; MOST: number; WISH: number
    topic(k: GuideTopic, lang: string): { k: GuideTopic; name: string; about: string; hint: string }
    ui(lang: string): Record<'h' | 'about' | 'say' | 'sayP' | 'go' | 'busy' | 'wish' | 'wishD' | 'wishP' | 'saved' | 'savedD' | 'name' | 'keep' | 'undo' | 'none' | 'copy' | 'copied', string>
      & Record<'use' | 'drop' | 'now' | 'kept', (name: string) => string>
    /** what goes with a question about these matters */
    words(sets: Own, topics?: GuideTopic[]): string
    /** all the texts as one, to be copied */
    text(sets: Own, lang: string): string
    /** a wish in somebody's words becomes settings: the question, and what is taken of the answer */
    ask(o: { said: string; sets: Own; lang: string; more?: More }): string
    read(text: string, o?: { more?: More }): { set: Record<string, unknown>; say: string } | null
    /** what really changes, and what brings the old values back */
    join(sets: Own, set: object): { next: Record<string, unknown>; back: Record<string, unknown> }
    guides(sets: Own): Record<GuideTopic, string>
    saved(sets: Own): Kept[]
    keep(sets: Own, name: string): Kept[] | null
    drop(sets: Own, name: string): Kept[]
    take(one: Kept): { wish: string; guides: Record<GuideTopic, string> }
    /** the name of the kept set that holds now */
    holds(sets: Own): string
  }
}
declare module 'archlens:fresh' {
  /** which version runs, in words, and what the button beside it does */
  export const Fresh: { state(): string; text(): string; button(): string; act(): void; due(): boolean; readonly trouble: string
    start(o: { lang: () => string; changed: () => void; tell: (says: string, name: string) => void }): void }
}
declare module 'archlens:real' { export const Real: { lookup(o: { asked: string; lang: string }): string } }
declare module 'archlens:shot' {
  export interface Card { key: string; want?: string; q?: string; h: string; say?: string; got?: string; tool?: { tool: string } | null; mark?: string; xy?: number[]; at?: number
    [more: string]: unknown }
  /** One place that was asked about, and its answers. It is plain, it is kept with the tree, and shot.js changes it in place. */
  export interface Place {
    id: string; turn: string; frag: string; q: string; at: number; now: string; shut: boolean; cards: Card[]
    node?: string; whole?: boolean; ask?: boolean; size?: number; end?: number; points?: number; mark?: string; xy?: number[]
    [more: string]: unknown
  }
  export interface Request { want?: string; q?: string; of?: string; key?: string; bare?: boolean; card?: Card; as?: string }
  export interface Note { goal?: string; now?: string; todo?: string; wrong: string[]; missing: string[]; key?: string }
  export interface RunOptions {
    kind?: string; signal: AbortSignal; pictures?: string[]; web?: boolean; asked?: string; look?: boolean
    onText?: (text: string) => void; onWait?: (said: string) => void; onSee?: (what: string) => void; onLook?: (words: string) => void; onRead?: (files?: string[]) => void
  }
  /** What was learned about drawing: a row for each picture, and the rules that the rows have become. */
  export interface Marks {
    rows: { id: string; at: number; by: number; shows: number; quick: number; true: number; looks: number; idea: string; good: string; bad: string; faults: string[] }[]
    rules: { rule: string; say: string; rows: string[] }[]; at: number; dropped: string[]
  }
  export interface Page {
    marks?: { get(): Promise<Marks>; put(item: object): Promise<Marks> }
    lang: string; more: object; off: string[]; how: unknown; draws: boolean; freehand: boolean; sees: boolean; web: boolean; wish: unknown; memo: unknown; adapt: boolean
    always(q: string): (() => void) | null
    /** each of several things by itself, and the same as slides with a voice */
    each?(r: Request): void
    slides?(r: Request): void
    fig(name: string, size: number): HTMLElement | null
    art(name: string, size: number, i: number): HTMLElement
    copy(text: string): void
    /** where the words stand that the pictures are about: the whole conversation, and the message that is explained */
    /** reads the lines aloud and says which one it has come to; without a voice they go by at the pace of reading */
    read?(lines: string[], heard: (i: number) => void): Promise<boolean>
    hush?(): void
    near?(): { all: HTMLElement; first: HTMLElement | null } | null
    help(): HTMLElement | null
    material(r: Request): Promise<object>
    noted(note: Note, key: string): void
    save(): void
    run(prompt: string, o: RunOptions): Promise<string>
    /** not there when this page has nothing bigger */
    wide?: (r: Request & { learn?: boolean }) => void
    learn?: (r: Request) => void
    remove(): void
    close(): void
  }
  export interface Api {
    root: HTMLElement; readonly busy: boolean; readonly card: Card | undefined
    ask(r: object): void; type(q: string): void; fix(q: string): void; pick(key: string): void
    open(): void; shut(): void; drop(): void; focus(): void
  }
  export interface Marker { button: HTMLButtonElement; bar: HTMLElement; take(q: string): string; clear(): void; readonly on: boolean; drop(): void }
  export const Shot: {
    mount(place: Place, page: Page): Api
    start(q?: string): object
    tidy(kept: unknown, more: object): Place | null
    few(cards: Card[], now: string, most: number): Card[]
    ever(wish: unknown, q: string): string
    keyOf(want: string, q: string): string
    keyAt(tab: string, of: string): string
    subjectOf(key: string): string
    noteOf(x: unknown): Note | null
    rich(box: HTMLElement, text: string): HTMLElement
    read(text: string, more: object): { svg?: string; h: string }
    drawing(o: { lang: string; of: string; about: string }): string
    svgOf(text: string): string
    picture(box: HTMLElement, svg: string, label?: string): boolean | number
    said(c: Card | undefined): string
    /** all the sentences of an answer, those under its pictures too */
    sayOf(c: Card | undefined): string
    subject(...asked: (string | undefined)[]): string
    /** takes the note off the beginning of what is being written; null when there is none */
    noteCut(text: string): { note?: Note; text: string } | null
    noteAsk(lang: string, was: boolean): string
    noteTold(note: Note): string
    whole(where: string): string
    GRASP: string
    looks: string
    grows(f: HTMLTextAreaElement, most?: number): HTMLTextAreaElement
    word(lang: string, key: string): string
    marker(o: { word: (key: string) => string; hosts: () => HTMLElement[]; go: (q: string) => void }): Marker
    MOST: number
    TABS: string[]
  }
}
declare module 'archlens:shot.css' {}
declare module 'archlens:program.css' {}
