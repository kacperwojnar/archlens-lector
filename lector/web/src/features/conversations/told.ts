import { connected } from '../../shared/api'
import { createStore } from '../../shared/store'
import { answerOf } from './turns'
import type { Chat, Turn } from './types'

/* What was explained in a conversation lies in a tree. The list needs only its head: how many explanations there are, and what
   they said the conversation is for, where it stands and what waits for the person. */
export interface Head {
  id: string; chat?: unknown; goal?: string; now?: string; todo?: string; seen?: number; shape?: unknown[][]; nodeCount?: number
  note?: { key?: string; wrong: string[]; missing: string[] }
}
export const heads = createStore<Map<string, Head>>(new Map())

export const treeIdOf = (c: { source: string; id: string }): string => `chat-${c.source}-${c.id.replace(/[^\w-]/g, '_').slice(0, 90)}`

export function toldIn(h: Head | undefined): number {
  if (!h) return 0
  const shape = h.shape ?? []
  /* the seventh word of a shape says whether anything was explained there; older ones count all but the root */
  return (shape[0]?.length ?? 0) > 6 ? shape.filter((x) => x[6]).length : Math.max(1, (shape.length || h.nodeCount || 1) - 1)
}

/** What waits there, or where it stands. Silent when the conversation has gone on since. */
export function gistOf(h: Head | undefined, c: Chat): { todo: boolean; text: string } | null {
  if (!h || (!h.now && !h.todo) || ((c.turns ?? 0) > 0 && (h.seen ?? -1) >= 0 && c.turns! - 1 > h.seen!)) return null
  return h.todo ? { todo: true, text: h.todo } : { todo: false, text: h.now ?? '' }
}

/** Says how far the conversation had come when something was understood of it. */
export function noteKeyOf(turns: Turn[]): string {
  const last = turns.at(-1)
  return last && turns.some((t) => t.role === 'assistant') ? `${last.n}:${answerOf(last).length}` : ''
}

/** What was just written into a tree, without asking the server for all of them. */
export const putHead = (h: Head): void => heads.set((was) => new Map(was).set(h.id, h))

export async function readHeads(): Promise<void> {
  const { local } = await connected()
  const got = await local?.get<{ trees?: Head[] }>('api/trees').catch(() => null)
  if (got?.trees) heads.set(new Map(got.trees.filter((h) => h.chat).map((h) => [h.id, h])))
}
