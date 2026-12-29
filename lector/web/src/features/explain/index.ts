import './cards/cards.css'
import './ways/ways.css'
import 'lector:deck.css'
import './explain.css'
import type { TurnTools } from '../conversations'
import { Actions, Answer } from './Answer'
import { TopicStamps } from './cards/Made'
import { followReading } from './cards/aloud'
import { followPanel } from './cards/player'
import { followCodeMap } from './codemap/follow'
import { followSession } from './session'
import { WatchOnMap } from './codemap/Buttons'
import { followSteps } from './step'
import { places } from './live'
import { bySelf, followShots } from './shots'

export { AskBar } from './AskBar'
export { MarkedWords } from './Marked'
export { Beside, useOpen } from './Beside'
export { WayNow, WayPick } from './cards/WayPick'
export { asksBefore, lesson } from './cards/brief'
export { moreTools } from './tools'
export { openInTalk } from './open'
export { markTold, notesTold, removeTold, renameTold } from './manage'
export { digInto } from './cards/dig'
export { explain } from './shots'
export { onePage } from './ever'
export { whenRead } from './session'
export { BeforeLesson } from './cards/BeforeLesson'
export { LessonSettings } from './cards/LessonSettings'
export { isOpen } from './cards/player'
export { MapButton } from './map/ThoughtMap'
export { CodeMapButton } from './codemap/Buttons'
export { SlidesButton } from './SlidesButton'
export { backTo, gatherAgain, makeSlides, messageOf } from './slides'
export { Star } from './Star'
export { WhereNow } from './WhereNow'
/** What this feature adds to every message. */
export const EXPLAINS: TurnTools = { Actions, places, Answer, Live: WatchOnMap, Topic: TopicStamps }
/** Listens to the open conversation as long as the page is open. */
export function followTalk(): () => void {
  const ends = [followShots(), followPanel(), followReading(), followSession(bySelf), followCodeMap(), followSteps()]
  return () => ends.forEach((end) => end())
}
