import type { Session } from '../know'
import type { DeckNode, Depth } from './types'

/** What the shared files of the cards ask about: they were written for a page on which one explanation is open. */
export const now: { session: Session | null; node: DeckNode | null; depth: Depth } = { session: null, node: null, depth: 'mid' }
