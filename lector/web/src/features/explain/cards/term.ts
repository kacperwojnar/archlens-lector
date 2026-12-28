import { createStore } from '../../../shared/store'

/** A word that is explained where it stands. ask: a question about it that a click can ask. */
export interface TermTip { at: DOMRect; name: string; text: string; ask?: string }
export const term = createStore<TermTip | null>(null)
export const showTerm = (at: DOMRect, name: string, text: string, ask?: string): void => term.set(text ? { at, name, text, ask } : null)
export const hideTerm = (): void => term.set(null)
