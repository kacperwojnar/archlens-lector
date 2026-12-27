import { textsNow } from '../../shared/texts'
import { TALKS } from './texts'
import type { Cloud } from './types'

/** What the add-on for the browser is doing, in one sentence. */
export function cloudSays(c: Cloud | null): string {
  const t = textsNow(TALKS)
  if (!c?.here) return c?.ever ? t.clAway : t.clWait
  if (c.on === 'signin') return t.clSign + (c.error ? ` (${c.error})` : '')
  if (c.on === 'chat') return t.clChat(c.done, c.total)
  if (c.on === 'code') return t.clCode(c.done, c.total)
  return c.on === 'ready' ? t.clDone(c.chats[0], c.code[0]) + (c.error ? ` ${t.clBad(c.error)}` : '') : t.clLook
}
/** Only while something is loaded, or the person has to do something. */
export const cloudBusy = (c: Cloud | null): boolean => !!c?.here && (['signin', 'chat', 'code'].includes(c.on ?? '') || !!c.error)
