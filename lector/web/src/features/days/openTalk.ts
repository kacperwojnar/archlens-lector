import { openOld } from '../../shared/navigation'

/** The conversation itself. It is shown by the old page until features/conversations is here; then also at the very message. */
export const openTalk = (talk: { source: string; id: string }): void => openOld({ v: 'chats', s: talk.source, c: talk.id })
