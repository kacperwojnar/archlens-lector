import { useHost } from '../shared/api'
import { openOld, type View } from '../shared/navigation'
import { useTexts } from '../shared/texts'
import { COMMON } from '../shared/texts/common'
import { Button } from '../shared/ui/controls'
import { APP } from './texts'

/** A place that is still on the old page. */
export function LaterPage({ view }: { view: View }) {
  const t = useTexts(COMMON), mine = useTexts(APP), here = useHost()
  const name = { chats: t.talks, days: t.days, trees: t.trees, new: t.fresh, sets: t.settings }[view]
  return (
    <section className="page narrow">
      <h1 className="pg-h">{name}</h1>
      <p className="pg-none">{view === 'days' ? mine.noServer : mine.later}</p>
      {here?.local && <Button look="btn" onClick={() => openOld({ v: view })}>{t.openOld}</Button>}
    </section>
  )
}
