import { go, place } from '../shared/navigation'
import { choose, settings } from '../shared/settings/settings'
import { createStore } from '../shared/store'
import { textsNow } from '../shared/texts'
import { COMMON } from '../shared/texts/common'
import { note } from '../shared/ui/toast'
import { isOpen } from '../features/explain'
import { openDays } from './open'

/** Whether the rail lies over the page as a drawer. */
export const drawer = createStore(false)
/** A day needs the room, and so does an explanation beside its conversation: the rail is narrow then. */
export const isSlim = (view: string | undefined): boolean => view === 'days' || view === 'slides' || (view === 'chats' && isOpen())

/** The keys that work everywhere, when nobody in front has used them. */
export function placeKey(e: KeyboardEvent): boolean {
  const key = e.key.toLowerCase(), view = place.get()?.v
  if (key === 'escape' && drawer.get()) { drawer.set(false); return true }
  if (key === '/') {
    drawer.set(isSlim(view) || innerWidth <= 900)
    setTimeout(() => document.getElementById('chatQ')?.focus()) // it may stand in the drawer that opens now
    return true
  }
  if (key === 'n') go({ v: 'new' })
  else if (key === 'p') go({ v: 'trees' })
  else if (key === 'd') openDays()
  else if (key === ',') go({ v: 'sets' })
  else if (key === 'm') {
    const on = !settings.get().sound, t = textsNow(COMMON)
    choose('sound', on)
    note(on ? t.soundOn : t.soundOff)
  } else if (key === 'escape' && view === 'atlas') go(place.get()?.d ? { v: 'atlas' } : { v: 'trees' })
  else if (key === 'escape' && view === 'patterns') go({ v: 'sets', d: 'look' })
  else if (key === 'escape' && view === 'review') go({ v: 'trees' })
  else if (key === 'escape' && view !== 'chats') go({ v: 'chats' })
  else return false
  drawer.set(false)
  return true
}
