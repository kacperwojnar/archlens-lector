import { createContext, type ComponentType } from 'react'
import { createStore, type Store } from '../../shared/store'
import type { Turn } from './types'

/* What another feature adds to a message. This feature knows none of them: the app hands them over. */
export interface Place { id: string; /** words of the message under which it stands; '' for the end of it */ frag: string }
export interface TurnTools {
  /** buttons under a reply. frag: only these words of it */
  Actions: ComponentType<{ turn: Turn; frag?: string }>
  /** beside what the agent does right now */
  Live?: ComponentType
  /** under what the person has written, when nobody has answered it */
  Topic?: ComponentType<{ turn: Turn }>
  /** what stands in the message, by the id of the turn */
  places: Store<Record<string, Place[]>>
  /** draws one of them */
  Answer: ComponentType<{ id: string }>
}
export const NO_TOOLS: TurnTools = { Actions: () => null, places: createStore({}), Answer: () => null }
export const TurnToolsContext = createContext<TurnTools>(NO_TOOLS)
