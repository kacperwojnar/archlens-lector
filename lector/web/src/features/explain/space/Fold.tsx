import { useEffect, useMemo, useRef, useState } from 'react'
import { useTexts } from '../../../shared/texts'
import { useRoom } from './Engraving'
import { inkOf, useInks } from './inks'
import { reduceMo } from '../cards/bridge'
import { coded } from '../cards/Text'
import { folded, glides, opened, sameBox, stripOf } from './folding'
import { Full } from './Full'
import { SPACE } from './texts'
import { depth, isIn, last, up, type Thing } from './things'
import { useSteps, type Shown } from './view'

/* The whole never leaves the screen: a part unfolds in its place and shows what it is made of, and its neighbours get narrower. Only the part that opens or closes
   glides. The others would push past each other, so they fade where they lie (`half` is not there yet), and come where they will lie. */
const HALF = 340
export function Fold({ s, things, at, go }: Shown) {
  const t = useTexts(SPACE), host = useRef<HTMLDivElement>(null), { w, h } = useRoom(host), inks = useInks(), [turn, setTurn] = useState({ at, was: at, half: true })
  if (turn.at !== at) setTurn({ at, was: turn.at, half: reduceMo() })
  const { was, half } = turn
  useEffect(() => {
    if (half) return
    const id = setTimeout(() => setTurn((x) => ({ ...x, half: true })), HALF)
    return () => clearTimeout(id)
  }, [at, half])
  const now = useMemo(() => (w && h ? folded(things, at, w, h) : null), [things, at, w, h]),
    before = useMemo(() => (w && h ? folded(things, was, w, h) : null), [things, was, w, h])
  const turned = useSteps((inwards, on) => { const over = on.closest<HTMLElement>('.fo-b')?.dataset.at; if (!inwards) { if (at) go(up(at)) } else if (over && over !== at) go(over) })
  const face = (x: Thing) => <>{x.at && <i className="sp-no">{last(x.at)}</i>}<b>{x.n}</b><span>{coded(x.h)}</span></>
  const opens = opened(was, at), within = (id: string) => opens != null && isIn(id, opens)
  return (
    <div className="fo" ref={host} onWheel={turned} data-rests={half} style={{ '--strip': `${stripOf(w)}px` } as object}>
      {now && before && things.filter((x) => now.has(x.at) || (!half && before.has(x.at))).map((x) => {
        const a = before.get(x.at), b = now.get(x.at), glide = glides(x.at, was, at, before, now), stays = half || glide || sameBox(a, b), box = (stays ? b : a) ?? { ...b!, as: 'gone' as const }
        const { l, t: top, w: wide, h: high, as } = box, on = x.at === at, old = !half && x.at === was && a?.text, text = on ? b?.text : old
        return (
          <div key={x.at || 'all'} className={['fo-b', `as-${as}`, glide && 'glide', !stays && 'leaves', x.at === opens ? 'opens' : within(x.at) && 'late'].filter(Boolean).join(' ')} data-at={x.at}
            style={{ left: l, top, width: wide, height: high, '--lines': high < 76 ? 1 : 2, zIndex: depth(x.at) + (within(x.at) ? 20 : 0), '--k': x.at ? inkOf(inks, x.at) : 'var(--ink)' } as object}>
            {!on && as !== 'gone' && <button type="button" className="fo-go" aria-label={t.goIn(`${last(x.at) || ''} ${x.n}`.trim())} title={x.h} onClick={() => go(x.at)} />}
            <div className="fo-f">{face(x)}</div>
            {text && <div className={on ? 'fo-t' : 'fo-t goes'} style={{ width: text.w, height: text.h }}><Full s={s} x={x} on={on} most={w > 700 ? 24 : 19} /></div>}
          </div>
        )
      })}
    </div>
  )
}
