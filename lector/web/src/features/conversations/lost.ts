import { newest } from '../../shared/trees'
import { pastedTalks } from './store'
import { treeIdOf } from './told'
import type { Turn } from './types'

/* A pasted text lies only in the browser, and only the newest ones stay there. What was explained of it lies with the server, so the
   words are kept beside that, and a conversation that is gone from the browser is put together again from there. */
const ROOM = 120_000 // characters; of a longer one its topic is enough
interface Kept { topic?: unknown; updatedAt?: string; talk?: unknown; shots?: { turn?: unknown }[]; nodes?: Record<string, { turn?: unknown }> }

/** The words of a pasted text, to be kept with its explanations. */
export function wordsToKeep(id: string): Turn[] | undefined {
  const turns = pastedTalks().find((x) => x.id === id)?.turns
  return turns?.length && JSON.stringify(turns).length <= ROOM ? turns : undefined
}

export interface Found { title: string; updated: string; turns: Turn[]; /** only the topic is left */ lost: boolean }
/** Its words, or, for one that was explained before they were kept, one message with its topic: the short answers stand under that. */
export async function findAgain(id: string): Promise<Found | null> {
  const doc = await newest<Kept>(treeIdOf({ source: 'paste', id })).catch(() => undefined), title = String(doc?.topic ?? '').trim()
  if (!doc || !title) return null
  const about = { title, updated: doc.updatedAt ?? '' }, turns = (Array.isArray(doc.talk) ? (doc.talk as Turn[]) : []).filter((x) => x?.id && typeof x.text === 'string')
  if (turns.length) return { ...about, turns, lost: false }
  const at = [...(doc.shots ?? []), ...Object.values(doc.nodes ?? {})].map((x) => String(x.turn ?? '')).filter(Boolean), ids = [...new Set(at)]
  return { ...about, lost: true, turns: (ids.length ? ids : ['t0']).map((x, n) => ({ id: x, n, role: 'user', text: n ? '…' : title, at: about.updated })) }
}
