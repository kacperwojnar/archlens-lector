import './cards/cards.css'
import './ways/ways.css'
import 'lector:deck.css'
import './explain.css'
import type { TurnTools } from '../conversations'
import { Actions, Answer } from './Answer'
import { followReading } from './cards/aloud'
import { followPanel } from './cards/player'
import { followSession } from './session'
import { places } from './live'
import { bySelf, followShots } from './shots'

export { AskBar } from './AskBar'
export { MarkedWords } from './Marked'
export { Beside, useOpen } from './Beside'
export { BeforeLesson } from './cards/BeforeLesson'
export { LessonSettings } from './cards/LessonSettings'
export { isOpen } from './cards/player'
export { MapButton } from './map/ThoughtMap'
export { SlidesButton } from './SlidesButton'
export { backTo, gatherAgain, messageOf } from './slides'
export { Star } from './Star'
/** What this feature adds to every message. */
export const EXPLAINS: TurnTools = { Actions, places, Answer }
/** Listens to the open conversation as long as the page is open. */
export function followTalk(): () => void {
  const ends = [followShots(), followPanel(), followReading(), followSession(bySelf)]
  return () => ends.forEach((end) => end())
}
