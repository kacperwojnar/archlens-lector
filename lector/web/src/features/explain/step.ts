import { go, isWalking, leaveStep, place } from '../../shared/navigation'
import { keyOf } from '../conversations'
import { closePanel, openNode, panel } from './cards/player'
import { nodeOf } from './cards/nodes'
import { mapState } from './map/state'
import { session } from './session'

/* What is open beside a conversation is one step in the history: the button of the browser, and on a phone the gesture, closes it, and forward opens it again. */
const shown = (): string => (mapState.get().on ? session.get()?.tree.doc.rootId ?? '' : panel.get()?.id ?? '')
/** Listens as long as the page is open. */
export function followSteps(): () => void {
  let wants = '', waits = false
  const here = () => { const s = session.get(), at = place.get(); return s && at?.v === 'chats' && keyOf({ source: at.s ?? '', id: at.c ?? '' }) === s.key ? s : null }
  const settle = () => {
    waits = false
    if (isWalking()) return // the history says what is open
    const at = place.get(), w = shown()
    if (at?.v !== 'chats' || !here() || wants) return
    if (w && !at.w) go({ ...at, w })
    else if (w && w !== at.w) go({ ...at, w }, true)
    else if (!w && at.w) leaveStep()
  }
  /* one click may close one thing and open another: that is one step */
  const moved = () => { if (!waits) { waits = true; queueMicrotask(settle) } }
  const reopen = () => {
    const s = here(), id = wants
    if (!s || !id) return
    wants = ''
    if (!shown() && nodeOf(s, id)) { if (id === s.tree.doc.rootId && !nodeOf(s, id)?.world) mapState.set((was) => ({ ...was, on: true })); else openNode(id) }
    moved()
  }
  const back = () => {
    const at = place.get()
    if (at?.v !== 'chats') return
    if (at.w) { wants = at.w; reopen() } else { wants = ''; if (shown()) closePanel() }
  }
  const ends = [panel.subscribe(moved), mapState.subscribe(moved), session.subscribe(reopen), place.subscribe(moved)]
  window.addEventListener('popstate', back)
  /* a page that is loaded begins with the conversation alone */
  const first = place.get()
  if (first?.w) go({ ...first, w: undefined }, true)
  return () => { ends.forEach((end) => end()); window.removeEventListener('popstate', back) }
}
