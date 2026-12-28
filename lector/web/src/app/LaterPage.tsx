import { useHost } from '../shared/api'
import { go, openOld, usePlace, type View } from '../shared/navigation'
import { useTexts } from '../shared/texts'
import { COMMON } from '../shared/texts/common'
import { Button } from '../shared/ui/controls'
import { APP } from './texts'

/** What can be made of a conversation is still on the old page. */
export function ExplainLater() {
  const mine = useTexts(APP), at = usePlace(), here = useHost()
  if (!here?.local || !at?.c || at.s === 'paste') return null
  return <Button title={mine.explainLater} onClick={() => openOld({ v: 'chats', s: at.s, c: at.c })}><i className="star" />{mine.explain}</Button>
}

/** A place that is still on the old page. */
export function LaterPage({ view }: { view: Exclude<View, 'full' | 'atlas' | 'slides' | 'review' | 'patterns'> }) {
  const t = useTexts(COMMON), mine = useTexts(APP), here = useHost()
  const name = { chats: t.talks, days: t.days, trees: t.trees, new: t.fresh, sets: t.settings }[view]
  return (
    <section className="page narrow">
      <h1 className="pg-h">{name}</h1>
      <p className="pg-none">{view === 'days' ? mine.noServer : mine.later}</p>
      {here?.local && <Button look="btn" onClick={() => openOld({ v: view })}>{t.openOld}</Button>}
      {view === 'trees' && <><div className="pg-sec"><h2>{mine.folders}</h2><p>{mine.foldersAbout}</p></div><Button onClick={() => go({ v: 'atlas' })}>{mine.openFolders}</Button></>}
    </section>
  )
}
