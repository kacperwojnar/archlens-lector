import { createStore } from '../../../shared/store'

/* Over the scene that answers the riddle lies a sheet of paper with the question on it, until the sentence comes that answers it: what
   a person sees click together themselves stays much longer than what they were told. The names of the scene that is covered now, and
   of the one whose sheet has been cut; '' when there is none. */
export const covered = createStore(''), uncovered = createStore('')
/** Gives back whether something was covered. */
export function uncover(): boolean {
  const name = covered.get()
  if (!name) return false
  uncovered.set(name)
  covered.set('')
  return true
}
/** The picture with the real names in place of the imagined ones, or the other way round. It stays so from scene to scene. */
export const flipped = createStore(false)
