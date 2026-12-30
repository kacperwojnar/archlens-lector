import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { frKids, type Part } from 'lector:fractal'
import { useKeys } from '../../../shared/keys'
import { useTexts } from '../../../shared/texts'
import { sentences } from '../cards/blocks'
import { goToCard, type Panel } from '../cards/player'
import { coded } from '../cards/Text'
import { CARDS } from '../cards/texts'
import type { CardStop, DeckNode } from '../cards/types'
import { canGrow, growAt, growing } from './grow'
import { Said } from './Place'
import { inkOf, Shell, useInks } from './Shell'
import { WAYS } from './texts'

/* An explanation as a fractal: one sentence holds the whole, it falls into a few parts, and each of them is again a sentence that falls into a few parts. The words
   stand on one side, the shell on the other, and both lead inwards. */

const up = (at: string): string => at.split('.').slice(0, -1).join('.')
const WHOLE = '0' // the stop of the whole
const go = (at: string): void => goToCard(at || WHOLE)

/** From the whole to where they are. */
function Trail({ parts, at }: { parts: Part[]; at: string }) {
  const t = useTexts(WAYS), steps = at.split('.').map((_, i, all) => all.slice(0, i + 1).join('.')), name = (x: string) => `${x} ${parts.find((y) => y.at === x)?.n ?? ''}`
  return (
    <nav className="fr-trail" aria-label={t.trail}>
      <button type="button" className="tk-link" onClick={() => go('')}>{t.whole}</button>
      {steps.map((x) => <span key={x}>› {x === at ? <b aria-current="step">{name(x)}</b> : <button type="button" className="tk-link" onClick={() => go(x)}>{name(x)}</button>}</span>)}
    </nav>
  )
}
/** What a part is made of. */
function Inside({ parts, hot, onHot }: { parts: Part[]; hot: string; onHot: (at: string) => void }) {
  const t = useTexts(WAYS), cards = useTexts(CARDS), inks = useInks()
  return (
    <div className="fr-in" role="group" aria-label={t.madeOf}>
      {parts.map((x, i) => (
        <button key={x.at} type="button" data-at={x.at} className={x.at === hot ? 'on' : undefined} style={{ '--no': `${22 + 8 * x.at.length}px` } as CSSProperties} title={t.goIn(`${x.at}: ${x.n}`)} onClick={() => go(x.at)}
          onPointerMove={() => onHot(x.at)} onPointerLeave={() => onHot('')} onFocus={() => onHot(x.at)} onBlur={() => onHot('')}>
          <i style={{ borderColor: inkOf(inks, x.at) }}>{x.at}</i><b>{x.n}</b><span>{i > 0 && x.by && <em>{cards[`by_${x.by}` as 'by_so']} </em>}{coded(x.h)}</span>
        </button>
      ))}
    </div>
  )
}
/** Nothing is written inside this part yet, or there is nothing smaller in it. */
function Deeper({ n, p, x }: { n: DeckNode; p: Panel; x: Part }) {
  const t = useTexts(WAYS), job = growing(n, x.at)
  if (job) return <p className="fr-more"><span className="fr-wait">{t.grows}</span><button type="button" className="tk-link" onClick={() => job.stop?.abort()}>{t.stopIt}</button></p>
  if (x.end) return <p className="fr-more"><i>{t.endK}</i> {coded(x.end)}</p>
  return canGrow(n, x) ? <p className="fr-more"><button type="button" className="btn" id="frGrow" onClick={() => void growAt(p.s, n, x)}>{t.growB}</button><small>{t.growD}</small></p> : null
}

export function Fractal({ n, p, s }: { n: DeckNode; p: Panel; s: CardStop }) {
  const t = useTexts(WAYS), cards = useTexts(CARDS), w = n.world!, frac = w.frac!, { parts, rule } = frac, [hot, setHot] = useState('')
  const at = s.k === 'part' ? s.id : '', x = parts.find((y) => y.at === at), inside = frKids(parts, at), open = inside.length ? at : up(at)
  const pick = (to: string) => { setHot(''); go(to) }
  /* on a narrow screen the shell lies above the words, and whoever goes in below wants to see it turn */
  const page = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { page.current?.scrollTo({ top: 0 }) }, [at])
  useKeys((e) => {
    if (e.key === 'ArrowDown' && inside.length) { pick(inside[0].at); return true }
    if (e.key === 'ArrowUp' && at) { pick(up(at)); return true }
    return false
  })
  return (
    <div className="wo-sc frac" ref={page}>
      <div className="fr-text" key={at}>
        {x ? <>
          <Trail parts={parts} at={at} />
          <Said tag="h2" list={[x.h]} />
          <Said look="wo-say" list={sentences(x.say)} />
          {x.same && <p className="fr-rule"><i>{t.ruleK}</i> {coded(x.same)}</p>}
          {x.c && <p className="wo-loc on">{x.c}</p>}
        </> : <>
          <p className="wo-kick">{cards.inOne}</p>
          <Said tag="h1" look="kick" list={[w.kick || w.title || n.title]} long={(w.kick || w.title).length} />
          {w.gist !== w.kick && <Said look="wo-say" list={sentences(w.gist)} />}
          {rule && <p className="fr-rule"><i>{t.ruleK}</i> {coded(rule)}</p>}
          {w.todo && <p className="wo-todo"><b>{cards.move}</b>{coded(w.todo)}</p>}
        </>}
        {inside.length > 0 && <Inside parts={inside} hot={hot} onHot={setHot} />}
        {x && (!inside.length || growing(n, at)) && <Deeper n={n} p={p} x={x} />}
      </div>
      <Shell frac={frac} open={open} lit={at === open ? '' : at} hot={hot} onHot={setHot} onPick={pick} onOut={() => pick(up(open))} out={t.goOut} />
    </div>
  )
}
