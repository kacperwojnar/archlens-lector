import './explain.css'
import type { TurnTools } from '../conversations'
import { Actions, Answer } from './Answer'
import { places } from './shots'

export { AskBar } from './AskBar'
export { MarkedWords } from './Marked'
export { followTalk } from './shots'
export { Star } from './Star'
/** What this feature adds to every message. */
export const EXPLAINS: TurnTools = { Actions, places, Answer }
