import { choose, settings } from '../../../shared/settings/settings'
import { createStore } from '../../../shared/store'

/* Whether everything is shown as one fractal, and where in it somebody stands. Where an explanation is open the panel knows the place, because reading aloud and
   questions go by it; `key` holds only what the panel cannot: the conversation, a short answer, one thing on a list. */
export interface SpaceState {
  on: boolean
  /** a thing (see keyOf), and where the panel stood when it was chosen: once that has moved on, the panel is right */
  key: string; was: string
}
export const space = createStore<SpaceState>({ on: false, key: '', was: '' })
export const closeSpace = (): void => space.set((now) => (now.on ? { on: false, key: '', was: '' } : now))

/** The ways of moving through it. The content is the same in all of them. */
export const VIEWS = ['flow', 'zoom', 'golden', 'fold', 'shell'] as const
export type View = (typeof VIEWS)[number]
export const viewNow = (): View => { const v = settings.get().space as View; return VIEWS.includes(v) ? v : 'flow' }
export const chooseView = (v: View): void => choose('space', v)
