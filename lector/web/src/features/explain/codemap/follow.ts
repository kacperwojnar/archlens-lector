import { keyOf, talk } from '../../conversations'
import { editsOf } from '../facts'
import { askInfo, hasMap } from './info'
import { goesOn } from './show'

/** Listens as long as the page is open: which conversation has a map, and what the agent has changed since. */
export function followCodeMap(): () => void {
  let was = '', key = '', timer: ReturnType<typeof setTimeout> | undefined
  const heard = () => {
    const { chat, turns, got } = talk.get()
    if (!chat || !got) return
    const first = key !== keyOf(chat), now = `${turns.reduce((n, t) => n + editsOf(t).length, 0)}|${chat.state ?? ''}`
    if (!first && now === was) return
    const ended = !first && now.endsWith('|done')
    key = keyOf(chat)
    was = now
    if (first || !hasMap()) void askInfo()
    clearTimeout(timer)
    if (!first) timer = setTimeout(() => goesOn(ended), 700)
  }
  heard()
  const end = talk.subscribe(heard)
  return () => { clearTimeout(timer); end() }
}
