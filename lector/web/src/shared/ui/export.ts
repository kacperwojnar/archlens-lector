import { createStore } from '../store'

/* Notes to keep: any feature may show some, one window shows them. */
export interface Notes { text: string; name: string }
export const notes = createStore<Notes | null>(null)
export const showNotes = (text: string, name: string): void => notes.set({ text, name })
