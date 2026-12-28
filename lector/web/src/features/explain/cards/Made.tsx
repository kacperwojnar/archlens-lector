import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { short } from '../../../shared/words'
import type { Turn } from '../../conversations'
import { session, whenRead } from '../session'
import { lesson } from './brief'
import { allNodes, isDeck, isEach, isLesson, isPlace, making, news } from './nodes'
import { openNode, panel } from './player'
import { WAYS } from '../ways/texts'
import { CARDS } from './texts'
import type { DeckNode } from './types'

const useMade = (): DeckNode[] => {
  const s = useStore(session)
  useStore(news)
  return s ? allNodes(s).filter((n) => n.world || n.d || n.lesson || making.has(n.id)).sort((a, b) => a.at - b.at) : []
}
function useKind() {
  const t = useTexts(CARDS), ways = useTexts(WAYS)
  return (n: DeckNode) => (making.has(n.id) ? t.making : isEach(n) ? ways.allK : isPlace(n) ? ways.worldK : !isDeck(n) ? t.oldK : isLesson(n) ? t.lesK : t.showK)
}

/** Under a reply: a lesson about it, and what was made of it already. */
export function Stamps({ turn }: { turn: Turn }) {
  const t = useTexts(CARDS), kind = useKind(), open = useStore(panel), mine = useMade().filter((n) => n.turn === turn.id && n.kind !== 'question')
  return (
    <>
      <button type="button" className="sm tk-learn" title={t.learnT} onClick={() => whenRead(() => lesson({ turn }))}>{t.learn}</button>
      {mine.map((n) => <button key={n.id} type="button" className={`tk-stamp${making.has(n.id) ? ' gen' : ''}${open?.id === n.id ? ' on' : ''}`} title={n.frag ? `„${short(n.frag, 160)}”` : undefined} data-node={n.id} onClick={() => openNode(n.id)}><b>{short(n.title, 60)}</b><i>{kind(n)}</i></button>)}
    </>
  )
}
