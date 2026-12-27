import { settings } from '../../shared/settings/settings'
import { textsNow } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { TALKS } from './texts'
import type { Chat } from './types'

type Held = Pick<Chat, 'source' | 'link' | 'there' | 'project'>

/** Who answers in it. */
export const agentOf = (c: Held): string => (c.source === 'cursor' ? 'Cursor' : c.source === 'paste' ? textsNow(COMMON).pasted : c.link ? 'Claude' : 'Claude Code')
/** Where it is held. Only claude.ai gives a link to it. */
export function placeOf(c: Held): string {
  if (c.source !== 'claude') return agentOf(c)
  return c.link ? 'claude.ai' : c.there ? textsNow(COMMON).inCloud : 'Claude Code'
}
export const whereOf = (c: Held): string => (c.project && c.project !== 'Cursor' && !c.link ? `${c.project} · ${placeOf(c)}` : placeOf(c))

export function ago(iso: string | undefined, now = Date.now()): string {
  const at = Date.parse(iso ?? ''), t = textsNow(TALKS)
  if (!at) return ''
  const minutes = Math.round((now - at) / 6e4)
  if (minutes < 1) return t.justNow
  if (minutes < 60) return t.mins(minutes)
  if (minutes < 1440 && new Date(at).getDate() === new Date(now).getDate()) return t.hours(Math.round(minutes / 60))
  return new Date(at).toLocaleDateString(settings.get().lang === 'pl' ? 'pl-PL' : 'en-GB', { day: 'numeric', month: 'short' })
}
