import { backTo, gatherAgain, messageOf } from '../features/explain'
import { dayAgain } from '../features/days'
import { followLessons } from '../features/lessons'
import { followDictation } from '../shared/dictation'
import { answerFor, origins } from '../shared/lesson/ports'
import { go } from '../shared/navigation'
import { followBridge } from './arch/bridge'
import { followInbox } from './new/inbox'
import { followSignIn } from './settings/sign'
import { followVersion } from './settings/version'

/** The features do not know each other. Whoever has something that another one can use is named here. */
export function connect(): void {
  followLessons()
  void followDictation()
  void followInbox()
  void followBridge()
  void followSignIn()
  void followVersion()
  answerFor(origins, {
    back: (from) => { if (from.src === 'day') go({ v: 'days', d: from.id }); else backTo(from) },
    message: messageOf,
    again: (from) => (from.src === 'day' ? dayAgain(from.id) : gatherAgain(from)),
  })
}
