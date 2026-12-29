import type { ReactNode } from 'react'
import { useHost } from '../../shared/api'
import { go } from '../../shared/navigation'
import { useStore } from '../../shared/store'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { Button } from '../../shared/ui/controls'
import { Figure } from '../../shared/ui/FigureBox'
import { list, type TalkState } from './store'
import { TALKS } from './texts'

const Said = ({ figure, title, children }: { figure?: string; title?: string; children: ReactNode }) => (
  <div className="tk-none">{figure && <Figure name={figure} size={190} moves />}{title && <h2>{title}</h2>}{children}</div>
)

/** In the place of a conversation: why there is none, and what can be done about it. */
export function Empty({ s, instead }: { s: TalkState; /** what can still be done without its words */ instead?: ReactNode }) {
  const t = useTexts(TALKS), common = useTexts(COMMON), here = useHost(), { whole, chats, cloud } = useStore(list)
  if (!s.chat) {
    if (!here || (here.local && !whole && !chats.length)) return <Said><p>{t.looking}</p></Said>
    const topic = <Button look="btn" onClick={() => go({ v: 'new' })}>{common.fresh}</Button>
    if (!here.local) return <Said figure="talk" title={t.artH}><p>{t.artP}</p>{topic}</Said>
    return <Said figure="talk" title={t.emptyH}><p>{t.emptyP}</p><p>{t.emptyP2}</p>{topic}</Said>
  }
  if (s.gone) return <Said figure="shell"><p>{t.gone}</p></Said>
  const { chat } = s, web = chat.link || chat.there
  if (!chat.bare && (!s.got || ['working', 'writing', 'asks'].includes(chat.state ?? ''))) return <Said><p>{t.opening}</p></Said>
  if (!web) {
    return (
      <Said figure="talk" title={t.bareH}>
        {instead ?? <><p>{t.bareP}</p><div className="tk-do"><Button look="btn" onClick={() => go({ v: 'new' })}>{common.fresh}</Button></div></>}
      </Said>
    )
  }
  const there = (look: string) => <a className={look} href={web} target="_blank" rel="noopener">{t.openThere}</a>
  return (
    <Said figure="talk" title={t.bareH}>
      <p>{cloud?.here ? t.bareSoon : t.addP}</p>
      <div className="tk-do">{cloud?.here ? there('btn') : <><Button look="btn" onClick={() => go({ v: 'full' })}>{t.clJoin}</Button>{there('sm')}</>}</div>
    </Said>
  )
}
