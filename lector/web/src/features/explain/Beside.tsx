import { useStore } from '../../shared/store'
import { news } from './cards/nodes'
import { Panel } from './cards/Panel'
import { panel } from './cards/player'
import { mapState } from './map/state'
import { ThoughtMap } from './map/ThoughtMap'
import { session } from './session'
import { inSpace } from './space/place'
import { Space } from './space/Space'
import { space } from './space/state'

export function useOpen(): boolean {
  const map = useStore(mapState).on, cards = !!useStore(panel), all = useStore(space).on
  return map || cards || all
}
/** What lies beside the conversation, or over it: one explanation, the map of all of them, or all of them as a fractal. */
export function Beside() {
  const { on } = useStore(mapState), s = useStore(session), p = useStore(panel), all = useStore(space).on
  useStore(news)
  if (on && s) return <ThoughtMap s={s} />
  return s && inSpace(all, p) ? <Space key={s.key} s={s} /> : <Panel />
}
