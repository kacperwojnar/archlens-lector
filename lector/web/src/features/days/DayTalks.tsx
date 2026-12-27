import { useTexts } from '../../shared/texts'
import { COMMON } from '../../shared/texts/common'
import { note } from '../../shared/ui/toast'
import { bare, fold } from '../../shared/words'
import { openConversation } from '../conversations'
import { spanOf } from './notes'
import { DAYS } from './texts'
import type { DayView, Talk } from './types'

const FILES = 5

function Row({ talk }: { talk: Talk }) {
  const t = useTexts(DAYS), common = useTexts(COMMON), files = talk.files ?? [], title = talk.title ?? ''
  const where = talk.source === 'cursor' ? 'Cursor' : talk.source === 'paste' ? common.pasted : talk.link ? 'claude.ai' : talk.there ? common.inCloud : 'Claude Code'
  const more = files.length > FILES ? ` +${files.length - FILES}` : ''
  const facts = [talk.gone ? t.gone : where, talk.bare ? common.titleOnly : t.asked(talk.asked ?? 0), files.length ? `${t.files}: ${files.slice(0, FILES).join(', ')}${more}` : '']
  return (
    <button type="button" className="dy-talk" onClick={() => (talk.gone ? note(t.goneTalk) : openConversation(talk))}>
      <i>{spanOf(talk)}</i>
      <span>
        <b>{title || common.untitled}</b>
        {talk.first && fold(talk.first) !== fold(title) && <q>{bare(talk.first)}</q>}
        <small>{facts.filter(Boolean).join(' · ')}</small>
      </span>
    </button>
  )
}

/** The conversations of a day, by project. */
export function DayTalks({ view }: { view: DayView | null }) {
  const t = useTexts(DAYS), common = useTexts(COMMON)
  if (!view) return <div className="dy-list"><p className="pg-none">{t.looking}</p></div>
  const groups = new Map<string, Talk[]>()
  for (const talk of view.talks) {
    const name = talk.link ? 'claude.ai' : talk.project || common.noProject
    groups.set(name, [...(groups.get(name) ?? []), talk])
  }
  return (
    <div className="dy-list">
      {[...groups].map(([name, talks]) => (
        <div key={name}>
          <div className="pg-sec"><h2>{name}</h2><p>{t.talks(talks.length)}</p></div>
          {talks.map((talk) => <Row key={`${talk.source}|${talk.id}`} talk={talk} />)}
        </div>
      ))}
    </div>
  )
}
