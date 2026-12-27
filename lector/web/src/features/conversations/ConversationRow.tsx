import { memo } from 'react'
import type { Lang } from '../../shared/settings/settings'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { bare } from '../../shared/words'
import { seek, seekIn, type Hit } from './search'
import { openConversation } from './store'
import { TALKS } from './texts'
import type { Chat } from './types'
import { ago, whereOf } from './where'

/* the end of a text, from a whole word on */
const tail = (s: string, n: number) => (s.length <= n ? s : `…${s.slice(-n).replace(/^\S*\s+(?=\S)/, '')}`)

interface Props { chat: Chat; on: boolean; hit: Hit | null; gist: string; todo: boolean; told: number; now: number; lang: Lang; onOpen: () => void }

/** One conversation in the list. */
export const ConversationRow = memo(function ConversationRow({ chat, on, hit, gist, todo, told, now, onOpen }: Props) {
  const t = useTexts(TALKS), common = useTexts(COMMON), asks = chat.state === 'asks'
  const facts = asks ? [t.asks] : [whereOf(chat), ago(chat.updated, now), chat.bare && common.titleOnly, chat.prompts && t.promptsOnly, chat.archived && t.archived]
  const open = () => {
    onOpen()
    openConversation(chat)
    if (hit) seekIn(chat, hit)
    else seek.set(null)
  }
  return (
    <button type="button" className={`tk-row${on ? ' on' : ''}${asks ? ' asks' : ''}`} aria-current={on || undefined} title={chat.state === 'working' ? t.working : asks ? t.asks : undefined} onClick={open}>
      <i className="tk-dot" data-s={chat.state || 'done'} />
      <b>{chat.title || common.untitled}</b>
      <span>{facts.filter(Boolean).join(' · ')}</span>
      <em title={told ? t.told(told) : undefined}>{told || ''}</em>
      <q>
        {hit?.match ? <>{tail(bare(hit.before), 46)}<mark>{bare(hit.match)}</mark>{bare(hit.after)}</> : gist && <>{todo && <b>{t.yourMove}: </b>}{bare(gist)}</>}
      </q>
    </button>
  )
})
