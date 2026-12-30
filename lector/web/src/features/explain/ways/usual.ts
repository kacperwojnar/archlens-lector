import { settings } from '../../../shared/settings/settings'
import { answerOf } from '../../conversations'
import type { Want } from '../cards/types'
import { leanNow } from '../ever'
import { isTopic, projectOf } from '../facts'
import { asksAll } from '../kinds'
import type { Session } from '../know'

/** Whether they want each one of several things: they say so, or it is what the agent had been asked for. A typed topic that belongs to
 *  no project has nothing to list from. */
export function wantsEach(s: Session, o: Want): boolean {
  if (o.q) return !(isTopic(s.turns) && !projectOf(s.chat)) && asksAll(o.q)
  if (o.frag || o.whole || o.tree || o.more != null || !o.turn) return false
  const asked = s.turns.slice(0, Math.max(0, s.turns.indexOf(o.turn))).findLast((x) => x.role === 'user')
  return !!asked && asksAll(asked.text || answerOf(asked))
}
/** How something is told when nobody has said how: as it was chosen for everything. */
export const usual = (s: Session, o: Want): Pick<Want, 'tell' | 'lean'> =>
  (wantsEach(s, o) ? { tell: 'all' } : settings.get().tell === 'all' ? { tell: 'all' } : settings.get().tell === 'world' ? { tell: 'world' } : settings.get().tell === 'fractal' ? { tell: 'fractal' } : { tell: 'show', lean: leanNow() })
