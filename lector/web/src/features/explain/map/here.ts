import { Press } from '../../../shared/engines'
import type { Session } from '../know'
import { mapState } from './state'

/** The next question starts here. */
export function askHere(id: string): void {
  mapState.set((was) => ({ ...was, from: id }))
  document.getElementById('woQ')?.focus()
}
/** The branches are printed in the two inks of the conversation first. Red is kept for what is wrong. */
export function setInks(s: Session): string[] {
  const [a, b] = Press.SETS[Press.hash(s.tree.doc.id) % Press.SETS.length]
  return [b, a, ...Object.values(Press.INK).filter((c) => c !== a && c !== b && c !== Press.INK.red)]
}
