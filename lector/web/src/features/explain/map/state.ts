import { createStore } from '../../../shared/store'

/* Whether the map of thoughts is open, and what is chosen in it. It lies over the conversation and over the explanation that was open. */
export interface MapState {
  on: boolean
  /** a question starts here: a thought, or a message */
  from: string
  /** only what waits for a second look */
  back: boolean
}
export const mapState = createStore<MapState>({ on: false, from: '', back: false })
export const closeMap = (): void => mapState.set((was) => (was.on ? { ...was, on: false, from: '' } : was))
