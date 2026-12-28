import { openNode } from './cards/player'
import { showAnswer } from './map/ask'
import { branchOf } from './map/change'
import { mapState } from './map/state'
import { isSmall } from './map/thoughts'
import { inside } from './slides'

/** Opens a conversation at one of its explanations, or at the map of all of them. */
export const openInTalk = (chat: { source: string; id: string }, tree: string, node = ''): void => inside({ src: chat.source, id: chat.id, tree }, (s) => {
  const n = node ? branchOf(s, node) : undefined
  if (n && isSmall(n)) showAnswer(s, n)
  else if (n) openNode(n.id)
  else mapState.set((was) => ({ ...was, on: true }))
})
