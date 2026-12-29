/* What lector/conversations/live.py and lector/conversations/chats.py give. */
export type State = 'working' | 'writing' | 'asks' | 'done' | ''

export interface Chat {
  source: string
  id: string
  title?: string
  project?: string
  updated?: string
  /** when the person wrote last */
  asked?: string
  state?: State
  /** only of claude.ai: the address there */
  link?: string
  /** a session of Claude Code in the cloud: the address there */
  there?: string
  /** only the title is here */
  bare?: boolean
  archived?: boolean
  /** only what the person asked is left */
  prompts?: boolean
  turns?: number
  /** claude.ai has newer messages; these go up to then */
  behind?: string
  kind?: string
  /** a pasted one whose words are gone; only its topic is left */
  lost?: boolean
  /** the project that a pasted text or a typed topic belongs to */
  about?: string
}

/** A step of the agent (n: the tool, d: what it touched), or something it said on the way (t). */
export interface Piece { n?: string; d?: string; t?: string }
export interface Turn { id: string; n: number; role: 'user' | 'assistant'; text: string; at?: string; kind?: string; stopped?: boolean; parts?: Piece[] }

export interface Problem { source: string; place?: string; why: string }
/** What the add-on for the browser is doing. */
export interface Cloud {
  can?: boolean; ever?: boolean; here?: boolean; on?: string; error?: string; folder?: string
  done: number; total: number; chats: [number, number]; code: [number, number]
}
/** What is happening to a file of Export data. */
export interface Export { can?: boolean; busy?: boolean; chats: number; n?: number; new?: number; error?: string }

export interface ChatNews extends Omit<Chat, 'turns'> { state: State; first: number; from: number; turns: Turn[] }

export const keyOf = (c: { source: string; id: string }): string => `${c.source}|${c.id}`
