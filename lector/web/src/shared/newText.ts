import { go } from './navigation'
import { createStore } from './store'

/** What New opens with: a question that was found somewhere else. It is taken once. */
export const newText = createStore('')
export function askInNew(text: string): void { newText.set(text); go({ v: 'new' }) }
