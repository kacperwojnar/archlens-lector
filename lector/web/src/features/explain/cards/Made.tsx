import { useEffect, useRef, useState } from 'react'
import { useKeys } from '../../../shared/keys'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { short } from '../../../shared/words'
import type { Turn } from '../../conversations'
import { session, whenRead } from '../session'
import { explainCards } from './make'
import { allNodes, isDeck, isLesson, making, news } from './nodes'
import { openNode, panel } from './player'
import { CARDS } from './texts'
import type { DeckNode } from './types'

const useMade = (): DeckNode[] => {
  const s = useStore(session)
  useStore(news)
  return s ? allNodes(s).filter((n) => n.world || n.d || n.lesson || making.has(n.id)).sort((a, b) => a.at - b.at) : []
}
function useKind() {
  const t = useTexts(CARDS)
  return (n: DeckNode) => (making.has(n.id) ? t.making : !isDeck(n) ? t.oldK : isLesson(n) ? t.lesK : t.showK)
}

/** Under a reply: a lesson about it, and what was made of it already. */
export function Stamps({ turn }: { turn: Turn }) {
  const t = useTexts(CARDS), kind = useKind(), open = useStore(panel), mine = useMade().filter((n) => n.turn === turn.id && n.kind !== 'question')
  return (
    <>
      <button type="button" className="sm tk-learn" title={t.learnT} onClick={() => whenRead(() => explainCards({ turn, lean: 'learn' }))}>{t.learn}</button>
      {mine.map((n) => <button key={n.id} type="button" className={`tk-stamp${making.has(n.id) ? ' gen' : ''}${open?.id === n.id ? ' on' : ''}`} title={n.frag ? `„${short(n.frag, 160)}”` : undefined} data-node={n.id} onClick={() => openNode(n.id)}><b>{short(n.title, 60)}</b><i>{kind(n)}</i></button>)}
    </>
  )
}
/** Beside the name of the conversation: everything that was explained in it. */
export function MadeList() {
  const t = useTexts(CARDS), kind = useKind(), all = useMade(), root = useStore(session)?.tree.doc.rootId, [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  useKeys((e) => { if (e.key !== 'Escape') return false; setOpen(false); return true }, open)
  if (!all.length) return null
  return (
    <div className="more" ref={box}>
      <button type="button" className="sm" id="tkMade" title={t.madeT} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>{t.made(all.length)}</button>
      <div className="menu" hidden={!open}>{all.map((n) => <button key={n.id} type="button" onClick={() => { setOpen(false); openNode(n.id) }}><b>{n.id === root ? t.rootH : short(n.title, 70)}</b><span>{kind(n)}</span></button>)}</div>
    </div>
  )
}
