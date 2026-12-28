import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { liveOf } from 'lector:live'
import { woFlipV, type Actor } from 'lector:ways'
import { dw } from 'lector:forms'
import { Plate, Press, Shot } from '../../../shared/engines'
import { useKeys } from '../../../shared/keys'
import { look } from '../../../shared/settings/look'
import { useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { figureElement } from '../../../shared/ui/figure'
import { drawMoving } from '../../../shared/ui/moving'
import { kolaz, reduceMo, tkInks } from '../cards/bridge'
import { pens } from '../cards/pens'
import { Art } from '../cards/Pictures'
import type { Panel } from '../cards/player'
import { reading, stopReading } from '../cards/aloud'
import { coded } from '../cards/Text'
import { CARDS } from '../cards/texts'
import type { DeckNode } from '../cards/types'
import { useWidth } from '../cards/useWidth'
import { canDraw, drawScenes, penOf } from './draw'
import { Actors, Said } from './Place'
import { spotFigure, type Scene as Moment } from './scenes'
import { WAYS } from './texts'
import { covered, flipped, uncover, uncovered } from './veil'

/** The large picture of a scene, its small moving one, or the figure of who acts in it. It is drawn into a root of its own, so that its
 *  styles touch nothing else. */
function Moving({ s, cast, flip, ground }: { s: Moment; cast: Actor[]; flip: boolean; ground: string }) {
  const box = useRef<HTMLDivElement>(null), W = useWidth(box), kind = useStore(look), { lang } = useSettings()
  useLayoutEffect(() => {
    const it = box.current, pic = it?.parentElement
    if (!it || !pic || !W) return
    const root = it.shadowRoot ?? it.attachShadow({ mode: 'open' }), inks = tkInks(), first = s.lines.find((l) => l.v)?.v, v = first && flip ? liveOf(woFlipV(first, cast)) ?? first : first
    const style = (css: string) => { const e = document.createElement('style'); e.textContent = css; root.replaceChildren(e) }
    if (s.plate) {
      const d = document.createElement('div'), wide = pic.clientWidth, thin = wide < 560
      style(`:host{display:block}div{height:${thin ? 'auto' : '100%'}}`)
      root.append(d)
      Plate.draw(d, s.plate, { lang, still: reduceMo(), cap: false, ...(thin ? {} : { fit: [wide, pic.clientHeight], w: wide }) })
    } else if (v) {
      const own = cast.map((c): [string, string] => [(flip ? woFlipV(c.a, cast) : c.a).toLowerCase(), c.f])
      drawMoving(root, v, { inks: ground === 'ga' ? [inks[1], inks[0]] : inks, bleed: !!ground, lang, own }, pic)
    } else {
      const actor = s.who.length ? cast[s.who[0]]?.f : ''
      style('.fg{display:block;height:100%;aspect-ratio:1;margin:auto}')
      root.append(figureElement(actor || Press.pick(`${s.title} ${s.points[0] ?? ''}`), 300, kolaz() ? inks[0] : undefined))
    }
  }, [s, cast, flip, ground, W, kind, lang])
  return <div className="wo-play" ref={box} />
}

/** The picture that was drawn for this scene. */
function Drawn({ s, id, off }: { s: Moment; id: string; off: boolean }) {
  const box = useRef<HTMLDivElement>(null), pen = useStore(pens)[id] as string | undefined, svg = s.pic || pen || ''
  useLayoutEffect(() => { if (box.current && svg) Shot.picture(box.current, svg, s.seen || s.title) }, [svg, s.seen, s.title])
  return <figure className="sx-pic wd" hidden={!svg || off}><div className="sx-canvas" ref={box} /><figcaption>{coded(s.seen)}</figcaption></figure>
}
function Picture({ n, i, s, flip, ground }: { n: DeckNode; i: number; s: Moment; flip: boolean; ground: string }) {
  const [moving, setMoving] = useState(false), id = penOf(n, i), pen = useStore(pens)[id] as string | undefined, drawable = canDraw(n, s), off = moving && !!s.pic
  return (
    <div className={drawable && (s.pic || pen) && !off ? 'wo-pic drawn' : 'wo-pic'}>
      <Moving s={s} cast={n.world?.cast ?? []} flip={flip} ground={ground} />
      {drawable && <Drawn s={s} id={id} off={off} />}
      {drawable && (s.pic || pen != null) && <button type="button" className="tk-link wd-alt" disabled={!s.pic} onClick={() => setMoving(!moving)}>{s.pic ? dw(off ? 'toDrawn' : 'toMoving') : dw('drawing')}</button>}
    </div>
  )
}

/** The sheet over the picture. It is cut in two when it goes. */
function Veil({ ask }: { ask: string }) {
  const t = useTexts(WAYS), half = (c: string) => <span className={`half ${c}`} aria-hidden={c === 'b' || undefined}><i>{t.pullK}</i><b>{ask}</b></span>
  return <button type="button" className="wo-veil" title={t.unveil} onClick={uncover}>{half('a')}{half('b')}</button>
}
function Torn({ ask }: { ask: string }) {
  const t = useTexts(WAYS), box = useRef<HTMLDivElement>(null), [gone, setGone] = useState(reduceMo)
  useLayoutEffect(() => {
    const how = { duration: 760, easing: 'steps(9)', fill: 'forwards' } as const, [a, b] = box.current?.children ?? []
    a?.animate([{ transform: 'none' }, { transform: 'translate(-112%,3%) rotate(-7deg)' }], how)
    b?.animate([{ transform: 'none' }, { transform: 'translate(112%,-2%) rotate(6deg)' }], how)
    const timer = setTimeout(() => setGone(true), 780)
    return () => clearTimeout(timer)
  }, [])
  if (gone) return null
  const half = (c: string) => <span className={`half ${c}`}><i>{t.pullK}</i><b>{ask}</b></span>
  return <div className="wo-veil torn" aria-hidden="true" ref={box}>{half('a')}{half('b')}</div>
}

/** One scene: the ground changes from scene to scene, the people and the inks stay. */
export function Scene({ n, p, i, s }: { n: DeckNode; p: Panel; i: number; s: Moment }) {
  const t = useTexts(WAYS), cards = useTexts(CARDS), { draw } = useSettings(), w = n.world!, cast = w.cast ?? [], flip = useStore(flipped) && cast.length > 0, name = `${n.id}|${i}`
  const [riddle] = useState(() => s.aha && !!w.pull && reading.get() && s.lines.length > 1 && !flip), open = useStore(uncovered) === name, veiled = riddle && !open
  useLayoutEffect(() => { if (riddle) covered.set(name); return () => { covered.set(''); uncovered.set('') } }, [riddle, name])
  useEffect(() => { drawScenes(p.s, n, i) }, [p.s, n, i, draw])
  const turn = () => { stopReading(); flipped.set((x) => !x) }
  useKeys((e) => { if (e.key.toLowerCase() !== 'r' || !cast.length) return false; turn(); return true })
  const ground = s.plate ? '' : ['gb', '', 'ga'][(i + 1 + Press.hash(n.id)) % 3], who = s.who.filter((k) => k < cast.length), fact = s.points.join(' ')
  const row = (label: string, value: ReactNode) => <div className="wo-real">{fact && cast.length > 0 ? <button type="button" title={`${t.flipT} (R)`} aria-pressed={flip} onClick={turn}>{label}</button> : <b>{label}</b>}{value}</div>
  const say = <Said look="wo-say" list={s.lines.map((l) => l.t)} />
  return (
    <>
      <div className={['wo-sc scene', ground, cast.length > 0 && 'cast', veiled && 'veiled', s.aha && 'aha', flip && 'flip', s.plate && 'plated'].filter(Boolean).join(' ')}>
        {veiled ? <div className="wo-pic"><Veil ask={w.pull!} /></div> : <Picture n={n} i={i} s={s} flip={flip} ground={ground} />}
        <div className="wo-sheet">
          {s.q && <blockquote className="wo-q">„{s.q.replace(/[`*]/g, '')}”</blockquote>}
          {(s.by || s.spot) && <p className="wo-at">{s.by && i > 0 && <b>{cards[`by_${s.by}` as 'by_so']}</b>}{s.spot && <><Art name={spotFigure(n, s)} size={30} /><i>{s.spot}</i></>}</p>}
          <h2>{(flip && s.real) || s.title}</h2>
          {flip && fact && <p className="wo-fact">{coded(fact)}</p>}
          {flip ? row(t.imagined, say) : <>{say}{fact && row(t.really, <span>{coded(fact)}</span>)}</>}
          {s.at && <p className="wo-loc">{s.at}</p>}
        </div>
        {riddle && open && <Torn ask={w.pull!} />}
      </div>
      {cast.length > 0 && <div className="wo-cast"><Actors cast={cast} who={who} size={64} flip={flip} /></div>}
    </>
  )
}
