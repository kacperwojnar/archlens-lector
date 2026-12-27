import './cards/cards.css'
import 'lector:deck.css'
import './explain.css'
import type { TurnTools } from '../conversations'
import { Actions, Answer } from './Answer'
import { followPanel } from './cards/player'
import { followSession } from './session'
import { bySelf, followShots, places } from './shots'

export { AskBar } from './AskBar'
export { MarkedWords } from './Marked'
export { MadeList } from './cards/Made'
export { Panel } from './cards/Panel'
export { panel } from './cards/player'
export { Star } from './Star'
/** What this feature adds to every message. */
export const EXPLAINS: TurnTools = { Actions, places, Answer }
/** Listens to the open conversation as long as the page is open. */
export function followTalk(): () => void {
  const ends = [followShots(), followPanel(), followSession(bySelf)]
  return () => ends.forEach((end) => end())
}
