import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { short } from '../../../shared/words'
import type { Turn } from '../../conversations'
import { session, whenRead } from '../session'
import { lesson } from './brief'
import { allNodes, isMap, making, news } from './nodes'
import { openNode, panel } from './player'
import { nameOf } from '../map/names'
import { MAP } from '../map/texts'
import { figureOf } from '../map/thoughts'
import { Art } from './Pictures'
import { CARDS } from './texts'
import type { DeckNode } from './types'

const useMade = (): DeckNode[] => {
  const s = useStore(session)
  useStore(news)
  return s ? allNodes(s).filter((n) => n.world || n.d || n.lesson || making.has(n.id)).sort((a, b) => a.at - b.at) : []
}

/** Under a reply: a lesson about it, and what was made of it already. */
export function Stamps({ turn }: { turn: Turn }) {
  const t = useTexts(CARDS), map = useTexts(MAP), open = useStore(panel), mine = useMade().filter((n) => n.turn === turn.id && n.kind !== 'question')
  return (
    <>
      <button type="button" className="sm tk-learn" title={t.learnT} onClick={() => whenRead(() => lesson({ turn }))}>{t.learn}</button>
      {mine.map((n) => <button key={n.id} type="button" className={`tk-stamp${isMap(n) ? ' map' : ''}${making.has(n.id) ? ' gen' : ''}${open?.id === n.id ? ' on' : ''}`} title={n.frag ? `„${short(n.frag, 160)}”` : undefined} data-node={n.id} onClick={() => openNode(n.id)}><Art name={figureOf(n)} size={48} /><b>{n.world || n.lesson ? short(n.title, 60) : t.making}</b><i className={n.mark === 'back' ? 'back' : undefined}>{n.mark === 'back' ? map.again : nameOf.kind(n)}</i></button>)}
    </>
  )
}
