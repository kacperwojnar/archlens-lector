import { openNode, setFull } from './cards/player'
import { showAnswer } from './map/ask'
import { branchOf } from './map/change'
import { mapState } from './map/state'
import { isSmall } from './map/thoughts'
import { inside } from './slides'

/** Opens a conversation at one of its explanations, or at the map of all of them. wide: nothing else is on the screen, as when it was looked for by itself. */
export const openInTalk = (chat: { source: string; id: string }, tree: string, node = '', wide = false): void => inside({ src: chat.source, id: chat.id, tree }, (s) => {
  const n = node ? branchOf(s, node) : undefined
  if (n && isSmall(n)) showAnswer(s, n)
  else if (n) { openNode(n.id); if (wide) setFull(true) }
  else mapState.set((was) => ({ ...was, on: true }))
})
