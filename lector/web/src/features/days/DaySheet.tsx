import type { ReactNode, Ref } from 'react'
import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { Button, IconButton } from '../../shared/ui/controls'
import { note } from '../../shared/ui/toast'
import { bare, clock, short } from '../../shared/words'
import { openConversation } from '../conversations'
import { DAYS, kindOf } from './texts'
import { sameTalk, type DayMap, type DayThought, type DayView, type Ref as Message } from './types'

const Part = ({ title, children }: { title: string; children: ReactNode }) => <div className="dy-src"><b>{title}</b>{children}</div>

function Quote({ it, map, view }: { it: Message; map: DayMap; view: DayView | null }) {
  const t = useTexts(DAYS), common = useTexts(COMMON), talk = map.talks.find((x) => sameTalk(x, it))
  const agent = it.source === 'cursor' ? 'Cursor' : talk?.link ? 'Claude' : 'Claude Code'
  const gone = view?.talks.some((x) => sameTalk(x, it) && x.gone)
  const about = [it.role === 'user' ? common.you : agent, clock(it.at), talk?.title && short(talk.title, 60), talk?.project]
  return (
    <button type="button" className="dy-q" onClick={() => (gone ? note(t.goneTalk) : openConversation({ source: it.source, id: it.chat, at: it.id }))}>
      <q>{bare(it.q)}</q><span>{about.filter(Boolean).join(' · ')}</span>
    </button>
  )
}

interface Props { ref: Ref<HTMLDivElement>; map: DayMap; view: DayView | null; at: DayThought | undefined; onSee: (id: string) => void }

/** Beside the map: one thought whole, with the very words it comes from and the way to them. */
export function DaySheet({ ref, map, view, at, onSee }: Props) {
  const t = useTexts(DAYS), common = useTexts(COMMON), find = (id: string) => map.thoughts.find((x) => x.id === id)
  if (!at) return <div className="dy-see" id="dySee" ref={ref} hidden />
  const rests = (at.of ?? []).map(find).filter((x) => !!x)
  const ties = map.links.filter((l) => l.a === at.id || l.b === at.id).map((l) => ({ how: l.how, to: find(l.a === at.id ? l.b : l.a) })).filter((x) => !!x.to)
  return (
    <div className="dy-see" id="dySee" ref={ref}>
      <IconButton icon="close" label={common.close} className="dy-x" onClick={() => onSee('')} />
      <i>{t[at.in]} · {kindOf(t, at.k)}</i>
      <h3>{at.h}</h3>
      <p>{at.say}</p>
      {!!at.from?.length && <Part title={t.from}>{at.from.map((r, i) => <Quote key={i} it={r} map={map} view={view} />)}</Part>}
      {rests.length > 0 && <Part title={t.of}>{rests.map((x) => <Button key={x.id} look="tk-link" onClick={() => onSee(x.id)}>{x.h}</Button>)}</Part>}
      {ties.length > 0 && <Part title={t.ties}>{ties.map(({ to, how }) => <Button key={to!.id} look="tk-link" onClick={() => onSee(to!.id)}>{`${to!.h} (${how})`}</Button>)}</Part>}
    </div>
  )
}
