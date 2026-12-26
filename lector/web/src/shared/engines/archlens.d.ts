/* The parts of the shared files that this page calls. */
declare module 'archlens:press' {
  export const Press: {
    INK: Record<string, string>
    SETS: [string, string][]
    has(name: string): boolean
    hash(s: string): number
    named(words: string): string
    pick(words: string, not: null, seed: number): string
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
    when?: number
    words?: string
    xy?: Point | null
    stops?: { t: string; f: string }[]
    /** the question of a dashed slip */
    q?: string
  }
  export interface Thread { a: string; b: string; how: string }
  export interface MindMap {
    set(data: { nodes: Thought[]; links: Thread[]; on: string }): void
    select(id: string): void
    fit(): Promise<void>
    frame(ids: string[], over: { right?: number; bottom?: number }): Promise<void>
    key(e: KeyboardEvent): boolean
    forget(): void
    stop(): void
    destroy(): void
  }
  export const Mind: {
    own(nodes: Thought[], pick: (n: Thought) => (string | undefined)[]): Thought[]
    mount(host: HTMLElement, o: {
      lang: () => string
      whole?: boolean
      open: (id: string) => void
      grow?: (slip: Thought) => void
      placed?: (at: Record<string, Point>) => void
      moved?: (at: Record<string, Point>) => void
      speak?: (text: string, alive: () => boolean) => Promise<boolean>
      hush?: () => void
    }): MindMap
  }
}
