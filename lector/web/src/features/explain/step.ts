import { go, isWalking, leaveStep, place } from '../../shared/navigation'
import { keyOf } from '../conversations'
import { closePanel, openNode, panel } from './cards/player'
import { isDeck, nodeOf } from './cards/nodes'
import { onePage } from './ever'
import { isTopic } from './facts'
import type { Session } from './know'
import { mapState } from './map/state'
import { space } from './space/state'
import { session, works } from './session'

/* What is open beside a conversation is one step in the history: the button of the browser, and on a phone the gesture, closes it, and forward opens it again. */
const shown = (): string => (mapState.get().on ? session.get()?.tree.doc.rootId ?? '' : panel.get()?.id ?? (space.get().on ? session.get()?.tree.doc.rootId ?? '' : ''))
/** A topic that was typed has nothing to read beside its explanation, so the last one opens together with it. */
const alone = (s: Session): string => (!onePage() || !isTopic(s.turns) || works(s) ? ''
  : Object.keys(s.tree.doc.nodes).map((id) => nodeOf(s, id)).filter(isDeck).reduce((a, n) => (!a || (n.at || 0) > (a.at || 0) ? n : a), undefined as { id: string; at?: number } | undefined)?.id ?? '')
/** Listens as long as the page is open. */
export function followSteps(): () => void {
  let wants = '', waits = false, met = ''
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
  const arrived = () => {
    const s = here()
    if (s && s.key !== met) { met = s.key; if (!wants && !shown()) wants = alone(s) }
    reopen()
  }
  const back = () => {
    const at = place.get()
    if (at?.v !== 'chats') return
    if (at.w) { wants = at.w; reopen() } else { wants = ''; if (shown()) closePanel() }
  }
  const ends = [panel.subscribe(moved), mapState.subscribe(moved), space.subscribe(moved), session.subscribe(arrived), place.subscribe(moved)]
  window.addEventListener('popstate', back)
  /* a page that is loaded begins with the conversation alone */
  const first = place.get()
  if (first?.w) go({ ...first, w: undefined }, true)
  return () => { ends.forEach((end) => end()); window.removeEventListener('popstate', back) }
}
