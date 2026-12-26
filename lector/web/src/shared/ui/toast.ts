import { createStore } from '../store'
import { textsNow } from '../texts'
import { COMMON } from '../texts/common'

/* One short word at the bottom of the page, with at most one thing to do about it. */
export interface Note { id: number; text: string; label?: string; run?: () => void }

export const toast = createStore<Note | null>(null)
let id = 0
let timer: ReturnType<typeof setTimeout> | undefined

export function shut(): void {
  clearTimeout(timer)
  toast.set(null)
}

/** Without a label the thing to do is to undo. */
export function note(text: string, act?: { label?: string; run: () => void }): void {
  clearTimeout(timer)
  toast.set({ id: ++id, text, ...(act ? { label: act.label ?? textsNow(COMMON).undo, run: act.run } : {}) })
  timer = setTimeout(() => toast.set(null), act ? 10_000 : 6_000)
}
