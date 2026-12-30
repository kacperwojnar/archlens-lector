import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { textsNow, useTexts } from '../../../shared/texts'
import { homeOf, isFractal, nodeOf } from '../cards/nodes'
import { openNode } from '../cards/player'
import { coded } from '../cards/Text'
import { CARDS } from '../cards/texts'
import type { Session } from '../know'
import { showAnswer } from '../map/ask'
import { branchOf } from '../map/change'
import { isSmall } from '../map/thoughts'
import { canGrow, growAt, growing } from '../ways/grow'
import { Said } from '../ways/Place'
import { WAYS } from '../ways/texts'
import { splitUp } from './place'
import { closeSpace } from './state'
import { SPACE } from './texts'
import { last, type Thing } from './things'

/* What stands in one thing. Every view shows this, so all of them say the same, and reading aloud finds its sentences in it. */

/** Whether something smaller can be asked for here. */
export const grows = (s: Session, x: Thing): boolean => { const n = x.part && nodeOf(s, x.node); return !!n && isFractal(n) && canGrow(n, x.part!) }
export const isGrowing = (s: Session, x: Thing): boolean => { const n = x.part && nodeOf(s, x.node); return !!n && !!growing(n, x.stop) }
export const goDeeper = (s: Session, x: Thing): void => { const n = nodeOf(s, x.node); if (n && x.part) void growAt(s, n, x.part) }

/** The number on it, and its name. */
export function Name({ x, children }: { x: Thing; children?: ReactNode }) { return <p className="sp-n">{x.at && <i className="sp-no">{last(x.at)}</i>}<span>{x.n}</span>{children}</p> }

/** Nothing is written inside yet, there is nothing smaller in it, or the rest of it stands somewhere else. */
function Deeper({ s, x }: { s: Session; x: Thing }) {
  const t = useTexts(SPACE), ways = useTexts(WAYS), n = nodeOf(s, x.node), job = n && x.part && growing(n, x.stop)
  if (job) return <p className="sp-more"><span className="fr-wait">{ways.grows}</span><button type="button" className="tk-link" onClick={() => job.stop?.abort()}>{ways.stopIt}</button></p>
  if (x.end) return <p className="sp-more"><i>{ways.endK}</i> {coded(x.end)}</p>
  if (x.gen) return <p className="sp-more"><span className="fr-wait">{t.writes}</span></p>
  if (grows(s, x)) return <p className="sp-more"><button type="button" className="btn" id="frGrow" onClick={() => goDeeper(s, x)}>{ways.growB}</button><small>{ways.growD}</small></p>
  if (x.kind === 'near') return <p className="sp-more"><button type="button" className="sm" onClick={() => { const one = branchOf(s, x.node); closeSpace(); if (one && isSmall(one)) showAnswer(s, one) }}>{t.where}</button></p>
  if (n?.lesson) return <p className="sp-more"><button type="button" className="sm" onClick={() => openNode(n.id)}>{t.slides}</button></p>
  if (n?.world && !isFractal(n) && x.kind !== 'some') return <p className="sp-more"><button type="button" className="sm" title={t.pageD} onClick={() => { closeSpace(); openNode(homeOf(n.id)) }}>{t.page}</button>
    {!x.stop && <button type="button" className="sm" id="spSplit" title={t.splitD} onClick={() => splitUp(s, n)}>{t.split}</button>}</p>
  return null
}

/** The words as large as their room allows, and never too small to read: then the room scrolls. */
function useFit(most: number, key: string) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const e = box.current
    if (!e) return
    const fit = () => { for (let size = most; ; size -= 0.5) { e.style.fontSize = `${size}px`; if (size <= 14.5 || e.scrollHeight <= e.clientHeight + 1) break } }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(e)
    return () => watch.disconnect()
  }, [most, key])
  return box
}
/** All of one thing. on: somebody stands at it. slip: the view itself shows where one can go deeper. */
export function Full({ s, x, on, most = 21, slip = false }: { s: Session; x: Thing; on: boolean; most?: number; slip?: boolean }) {
  const t = useTexts(WAYS), cards = useTexts(CARDS), by = x.by && textsNow(CARDS)[`by_${x.by}` as 'by_so'], box = useFit(most, `${x.h}${x.say.join()}${x.todo}${x.gen}`)
  const said = on ? <><Said tag={x.at ? 'h2' : 'h1'} list={[x.h]} />{x.say.length > 0 && <Said look="sp-say" list={x.say} />}</>
    : <><p className="sp-h">{coded(x.h)}</p>{x.say.length > 0 && <p className="sp-say">{coded(x.say.join(' '))}</p>}</>
  return (
    <div className={on ? 'sp-full sp-now' : 'sp-full'} ref={box}>
      <div>
        <Name x={x}>{by && <em>{by}</em>}</Name>
        {said}
        {x.same && <p className="sp-same"><i>{t.ruleK}</i> {coded(x.same)}</p>}
        {x.todo && <p className="sp-todo"><i>{cards.move}</i> {coded(x.todo)}</p>}
        {x.c && <p className="sp-c">{x.c}</p>}
        {on && !(slip && (grows(s, x) || isGrowing(s, x))) && <Deeper s={s} x={x} />}
      </div>
    </div>
  )
}
