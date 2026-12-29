import { textsNow } from '../../shared/texts'
import { note } from '../../shared/ui/toast'
import { keyOf, type Chat } from '../conversations'
import type { Session } from './know'
import { branchOf, cut, grows, rename, setMark, type Mark } from './map/change'
import { oneNote } from './map/notes'
import { MAP } from './map/texts'
import { heldSession } from './session'
import { loadTree, saved } from './tree'

/* What the Library does with explanations whose conversation is not open. When it is, or something is still being written in it, the
   same one is changed that is on the screen, so that nothing older is written over it. */
export type Owner = Pick<Chat, 'source' | 'id' | 'title' | 'project'>
async function sessionOf(chat: Owner): Promise<Session> {
  const held = heldSession(keyOf(chat))
  if (held) return held
  await saved()
  return { key: keyOf(chat), chat, turns: [], tree: await loadTree(chat) }
}

export const renameTold = async (chat: Owner, id: string, title: string): Promise<void> => { rename(await sessionOf(chat), id, title); await saved() }
export async function markTold(chat: Owner, id: string, mark: Mark): Promise<void> {
  const s = await sessionOf(chat), n = branchOf(s, id)
  if (n) setMark(s, n, mark)
  await saved()
}
export const notesTold = async (chat: Owner, id: string): Promise<string> => oneNote(await sessionOf(chat), id)
/** null: something there is still being written. */
export async function removeTold(chat: Owner, ids: string[]): Promise<(() => Promise<void>) | null> {
  const s = await sessionOf(chat)
  if (grows(s, ids)) { note(textsNow(MAP).busy); return null }
  const undo = cut(s, ids)
  await saved()
  return async () => { undo(); await saved() }
}
