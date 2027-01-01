import type { Provider } from '../settings/settings'

/* What the page can do with the place it runs in. There are two places, the server of this computer (server.ts) and claude.ai
   (claude.ts). The rest of the page knows only this interface, so a feature asks a question or saves a file the same way in both. */
export type Kind = 'ask' | 'shot' | 'clear' | 'each' | 'draw' | 'free' | 'whole' | 'best'
export type Tier = 'quick' | 'standard' | 'clear' | 'best'

/** What the program does before its first word. */
export interface Wait { on: string; turn?: number; q?: string }

export interface AskOptions {
  /** what is asked for; it decides the model */
  kind: Kind
  /** where the conversation comes from that it is about; it decides whose plan */
  src?: string
  signal?: AbortSignal
  web?: boolean
  look?: { source: string; id: string }
  /** what the model sees with the question: JPEG in base64. Only the server of this computer can hand it over */
  pictures?: string[]
  /** all that was written so far, each time some more has come */
  onText?: (text: string) => void
  onWait?: (wait: Wait) => void
}

export interface Usage {
  inputTokens: number
  outputTokens: number
  cost?: number
  model?: string
  provider?: string
  stop?: string
  /** the files of the project that it opened */
  read?: string[]
  /** it broke off, but there is something to read */
  error?: string
}

export interface Answer {
  text: string
  usage: Usage | null
  by: Provider
  /** the best model was asked for and another one answered */
  otherModel?: boolean
}

export interface ProviderState { available: boolean; signedIn?: boolean; installed?: boolean; reason?: string; via?: string; label?: string }
export interface Config {
  ok: true
  providers?: Partial<Record<Provider, ProviderState>>
  models?: { standard?: string; best?: string; quick?: string }
  login?: unknown
}

/** What only the server of this computer has: conversations, days, trees. */
export interface Local {
  get<T>(path: string): Promise<T>
  post<T>(path: string, body: unknown): Promise<T>
  /** an answer that comes line by line, each of them JSON */
  lines<T>(path: string, body: unknown, heard: (line: T) => void, signal: AbortSignal): Promise<void>
  /** what goes on, as it happens; the caller closes it */
  events(path: string): EventSource
  /** a file, and how much of it is there, from 0 to 100 */
  upload(path: string, file: File, told: (percent: number) => void): Promise<void>
}

/** Claude's voice; without it the browser reads. */
export interface Tts {
  speak(lines: { text: string; id: string; language: string; rate: number; voice?: string }[]): Promise<unknown>
  stop(): void
  pause?(): void
  resume?(): void
  setRate?(rate: number): void
  /** says which line is being read now */
  onLine?(heard: (x: { id: string }) => void): unknown
}

/** A tree as one object, with its nodes in it. */
export interface TreeFile { id: string; nodes: Record<string, object>; [more: string]: unknown }
/** The trees in the database of the artifact. With a server they are files, reached through `local`. */
export interface Trees {
  load(id: string): Promise<TreeFile | undefined>
  save(tree: TreeFile): Promise<void>
  /** what is written beside each tree, without its nodes, the newest first */
  list(): Promise<object[]>
  remove(id: string): Promise<void>
}

/** What was sent here from another chat (/tolearn) or from the map of archlens. */
export interface Inbox {
  /** tells what lies there, now and whenever that changes; stale: it comes from what this browser remembers */
  watch(heard: (list: { id: string; [more: string]: unknown }[], stale: boolean) => void): void
  put(id: string, doc: object): Promise<void>
  mark(id: string, status: 'new' | 'started'): Promise<void>
  /** gives back what was removed */
  remove(id: string): Promise<object | null>
}

/** Speech that becomes text: of Claude, or of the browser. */
export interface Dictation {
  start(): Promise<unknown>
  stop(): Promise<unknown>
  onPartial(heard: (x: { text: string }) => void): unknown
  onFinal(heard: (x: { text: string }) => void): unknown
  onState(heard: (x: { state: string; reason?: string }) => void): unknown
}

/** Lector installed as an app of claude.ai on a computer; in a browser only the way to install it is there. */
export interface Desktop {
  fs?: {
    exists(path: string): Promise<boolean>
    readdir(path: string): Promise<{ name: string; isFile: boolean }[]>
    readFile(path: string, as: 'utf8'): Promise<string>
    mkdir(path: string, o: { recursive: boolean }): Promise<unknown>
    rename(from: string, to: string): Promise<unknown>
  }
  app?: { dock: { setIcon(url: string): unknown } }
  window?: { show(): unknown }
  permissions: { state(name: string): Promise<string>; request(names: string[]): Promise<Record<string, string>>; manage(): Promise<unknown> }
  install?: { state(): Promise<string>; request(): Promise<string>; open?(): Promise<unknown> }
}

/** The maps of projects in the database of the artifact; a server keeps none, so they are in the browser. */
export interface ProjectMaps {
  list(): Promise<object[]>
  save(id: string, doc: object): Promise<void>
  remove(id: string): Promise<void>
}

export interface Host {
  mode: 'server' | 'claude' | 'none'
  config: Config | null
  local: Local | null
  tts: Tts | null
  trees: Trees | null
  projects: ProjectMaps | null
  inbox: Inbox | null
  dictation: Dictation | null
  desktop: Desktop | null
  /** whether this plan can answer now */
  ready(provider: Provider): boolean
  ask(prompt: string, o: AskOptions): Promise<Answer>
  /** null where nothing can be saved */
  saveFile: ((name: string, text: string) => Promise<void>) | null
}
