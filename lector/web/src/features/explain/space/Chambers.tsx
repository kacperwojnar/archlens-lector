import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTexts } from '../../../shared/texts'
import { inkOf, useInks } from './inks'
import { Shell } from './Shell'
import { WAYS } from '../ways/texts'
import { coded } from '../cards/Text'
import { Full } from './Full'
import { SPACE } from './texts'
import { kidsOf, last, thingAt, up } from './things'
import { useSteps, type Shown } from './view'

/* The words on one side, on the other a shell cut open, with an engraving in the chamber of every part. */
export function Chambers({ s, things, at, go }: Shown) {
  const t = useTexts(SPACE), ways = useTexts(WAYS), inks = useInks(), [hot, setHot] = useState(''), kids = kidsOf(things, at), open = kids.length ? at : up(at)
  const parts = useMemo(() => things.filter((x) => x.at), [things]), pick = (to: string) => { setHot(''); go(to) }
  const turned = useSteps((inwards, on) => { const over = on.closest<HTMLElement>('[data-at]')?.dataset.at; if (!inwards) { if (at) pick(up(at)) } else if (over && over !== at) pick(over); else if (kids.length) pick(kids[0].at) })
  /* on a phone the list lies under the shell, and whoever chooses in it wants to see where they have come */
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { box.current!.scrollTop = 0 }, [at])
  return (
    <div className="frac" ref={box} onWheel={turned}>
      <div className="fr-text" key={at}>
        <Full s={s} x={thingAt(things, at)} on most={innerWidth < 700 ? 18 : 22} />
        {kids.length > 0 && (
          <div className="fr-in" role="group" aria-label={ways.madeOf}>
            {kids.map((x) => (
              <button key={x.at} type="button" data-at={x.at} className={x.at === hot ? 'on' : undefined} title={t.goIn(x.n)} onClick={() => pick(x.at)}
                onPointerMove={() => setHot(x.at)} onPointerLeave={() => setHot('')} onFocus={() => setHot(x.at)} onBlur={() => setHot('')}>
                <i style={{ borderColor: inkOf(inks, x.at) }}>{last(x.at)}</i><b>{x.n}</b><span>{coded(x.h)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <Shell parts={parts} open={open} lit={at === open ? '' : at} hot={hot} onHot={setHot} onPick={pick} onOut={() => pick(up(open))} out={t.goOut} />
    </div>
  )
}
