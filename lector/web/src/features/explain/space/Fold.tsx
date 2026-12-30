import { useMemo, useRef } from 'react'
import { useTexts } from '../../../shared/texts'
import { useRoom } from './Engraving'
import { inkOf, useInks } from './inks'
import { coded } from '../cards/Text'
import { folded, stripOf } from './folding'
import { Full } from './Full'
import { SPACE } from './texts'
import { last, up, type Thing } from './things'
import { useSteps, type Shown } from './view'

/* The whole never leaves the screen: a part unfolds in its place and shows what it is made of, and its neighbours get narrower. */
export function Fold({ s, things, at, go }: Shown) {
  const t = useTexts(SPACE), host = useRef<HTMLDivElement>(null), { w, h } = useRoom(host), inks = useInks(),
    boxes = useMemo(() => (w && h ? folded(things, at, w, h) : null), [things, at, w, h])
  const turned = useSteps((inwards, on) => { const over = on.closest<HTMLElement>('.fo-b')?.dataset.at; if (!inwards) { if (at) go(up(at)) } else if (over && over !== at) go(over) })
  const face = (x: Thing) => <>{x.at && <i className="sp-no">{last(x.at)}</i>}<b>{x.n}</b><span>{coded(x.h)}</span></>
  return (
    <div className="fo" ref={host} onWheel={turned} style={{ '--strip': `${stripOf(w)}px` } as object}>
      {boxes && things.filter((x) => boxes.has(x.at)).map((x) => {
        const { l, t: top, w: wide, h: high, as, text } = boxes.get(x.at)!, on = x.at === at
        return (
          <div key={x.at || 'all'} className={`fo-b as-${as}`} data-at={x.at} style={{ left: l, top, width: wide, height: high, '--lines': high < 76 ? 1 : 2, zIndex: x.at ? x.at.split('.').length : 0, '--k': x.at ? inkOf(inks, x.at) : 'var(--ink)' } as object}>
            {!on && as !== 'gone' && <button type="button" className="fo-go" aria-label={t.goIn(`${last(x.at) || ''} ${x.n}`.trim())} title={x.h} onClick={() => go(x.at)} />}
            <div className="fo-f">{face(x)}</div>
            {on && text && <div className="fo-t" style={{ width: text.w, height: text.h }}><Full s={s} x={x} on most={w > 700 ? 24 : 19} /></div>}
          </div>
        )
      })}
    </div>
  )
}
