import { useStore } from '../../shared/store'
import { Panel } from './cards/Panel'
import { panel } from './cards/player'
import { mapState } from './map/state'
import { ThoughtMap } from './map/ThoughtMap'
import { session } from './session'

export function useOpen(): boolean {
  const map = useStore(mapState).on, cards = !!useStore(panel)
  return map || cards
}
/** What lies beside the conversation: one explanation, or the map of all of them. */
export function Beside() {
  const { on } = useStore(mapState), s = useStore(session)
  return on && s ? <ThoughtMap s={s} /> : <Panel />
}
