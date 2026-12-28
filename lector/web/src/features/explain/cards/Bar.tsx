import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Deck } from 'lector:engine'
import { dw } from 'lector:forms'
import { br, BRKEYS } from 'lector:texts'
import { useKeys } from '../../../shared/keys'
import { choose, useSettings } from '../../../shared/settings/settings'
import { useTexts } from '../../../shared/texts'
import { short } from '../../../shared/words'
import { turnRest } from './again'
import { another, jobName, want } from './make'
import { cardsOf, depthOf, faceOf, isLesson, jobsOf, making } from './nodes'
import { goToCard, setDepth, viewOf } from './player'
import { CARDS } from './texts'
import type { CardStop, DeckNode, Depth } from './types'

interface Item { title: string; about: string; run: () => void; on?: boolean }
interface Spot { wo: HTMLElement; style: { top: number; left: number; maxHeight: number } }
/** A list of choices under its button. It lies in the panel and not in the bar, which on a phone scrolls sideways and would cut it. */
function Choices({ id, look, label, items, children,
  plain }: { id: string; look: string; label: string; items: Item[]; children: ReactNode; /** what stands on it is its name */ plain?: boolean }) {
  const [open, setOpen] = useState<Spot | null>(null), button = useRef<HTMLButtonElement>(null), list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (![button, list].some((x) => x.current?.contains(e.target as Node))) setOpen(null) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  useKeys((e) => { if (e.key !== 'Escape') return false; setOpen(null); return true }, !!open)
  const toggle = () => {
    const b = button.current, wo = b?.closest<HTMLElement>('#wo')
    if (!b || !wo || open) { setOpen(null); return }
    const r = b.getBoundingClientRect(), w = wo.getBoundingClientRect(), wide = Math.min(400, w.width - 20)
    setOpen({ wo, style: { top: r.bottom - w.top + 6, left: Math.max(10, Math.min(w.width - wide - 10, r.left - w.left)), maxHeight: w.bottom - r.bottom - 24 } })
  }
  const menu = open && (
    <div className="menu" id="dkMenu" ref={list} style={open.style}>
      {items.map((x) => <button key={x.title} type="button" className={x.on ? 'on' : undefined} onClick={() => { setOpen(null); x.run() }}><b>{x.title}</b><span>{x.about}</span></button>)}
    </div>
  )
  return (
    <>
      <button type="button" id={id} ref={button} className={look} title={label} aria-label={plain ? undefined : label} aria-haspopup="true" aria-expanded={!!open} onClick={toggle}>{children}</button>
      {menu && createPortal(menu, open.wo)}
    </>
  )
}
const WAYS = ['real', 'learn', 'show', 'easy', 'see', 'facts', 'recall', 'deep'] as const

/** The same matter in another way, as an explanation of its own. */
function Ways({ n }: { n: DeckNode }) {
  const t = useTexts(CARDS), { tell } = useSettings(), lean = n.world?.stage?.lean || 'show', name = (w: string) => t[`way_${w}` as 'way_show'] ?? w
  const list = [...WAYS, ...(lean === 'quick' ? ['quick'] : []), ...(tell === 'own' || lean === 'own' ? ['own'] : [])]
  const items = list.map((w) => ({ title: name(w), about: t[`wayD_${w}` as 'wayD_show'], on: w === lean, run: () => { if (w !== lean) another(n, w === 'show' ? '' : w) } }))
  return <Choices id="dkWay" look="dk-way" label={`${dw('way')}: ${dw('wayT')}`} items={items}><b>{name(lean)}</b></Choices>
}
function Angles({ n, s, onWish }: { n: DeckNode; s: CardStop; onWish: () => void }) {
  const st = cardsOf(n), jobs = jobsOf(n), gen = making.has(n.id), own = s.c && (s.c.re ? st.cards.find((c) => c.id === s.c!.re) ?? s.c : s.c), now = own?.a ?? s.job?.a ?? '',
    offers = Deck.offers(st.cards, st.offer)
  const free = offers.filter((x) => !jobs.some((j) => j.a === x.a && !j.re)).filter((x, i) => x.t || i < 2).slice(0, 3)
  return (
    <div className="dk-rail" role="group" aria-label={dw('angles')}>
      {[...new Set(st.cards.filter((c) => !c.re).map((c) => c.a))].map((a) => {
        const first = st.cards.find((c) => c.a === a && !c.re)!
        return <button key={a} type="button" className="dk-a" title={faceOf(n,
          first).h} aria-pressed={a === now} onClick={() => goToCard(first.id)}>{a === 'own' ? short(first.own || dw('own'), 26) : dw(a)}</button>
      })}
      {jobs.filter((j) => !j.re && !j.level && !j.got).map((j) => <button key={j.id} type="button" className="dk-a busy" aria-pressed={s.id === j.id} onClick={() => goToCard(j.id)}>{jobName(j)}</button>)}
      {!gen && free.map((x) => <button key={x.a} type="button" className="dk-a add" title={x.t || dw(`${x.a}_d`)} onClick={() => want({ a: x.a, t: x.t })}>+ {dw(x.a)}</button>)}
      <Choices id="dkMore" look="dk-a add" label={dw('moreT')} items={[...offers.map((x) => ({ title: dw(x.a), about: x.t || dw(`${x.a}_d`), run: () => want({ a: x.a,
        t: x.t }) })), { title: dw('wishT'), about: dw('own_d'), run: onWish }]}>{gen ? '+' : dw('more')}</Choices>
    </div>
  )
}
const SHAPES = { slides: <rect x="1.5" y="1.5" width="16" height="12" />, page: <><rect x="1.5" y="1" width="16" height="5" /><rect x="1.5" y="9" width="16" height="5" /></> }

/** Above the cards stands what is needed while reading: how deep. The rest waits behind one button. */
export function Bar({ n, s, onWish }: { n: DeckNode; s: CardStop; onWish: () => void }) {
  const { bar } = useSettings(), lesson = isLesson(n), now = depthOf(n), view = viewOf(n)
  const depth = (
    <div className="seg dk-depth" role="group" aria-label={dw('depth')}>
      {Deck.DEPTHS.map((d: Depth) => <button key={d} type="button" title={`${dw(`${d}T`)} (↑ ↓)`} aria-pressed={d === now} onClick={() => deepen(d)}>{dw(d)}</button>)}
    </div>
  )
  const see = (
    <div className="seg dk-view" role="group" aria-label={dw('view')}>
      {(['slides', 'page'] as const).map((v) => <button key={v} type="button" title={`${dw(v)}: ${dw(`${v}T`)}`} aria-label={dw(v)} aria-pressed={v === view} onClick={() => choose('view', v)}><svg viewBox="0 0 19 15" aria-hidden="true">{SHAPES[v]}</svg></button>)}
    </div>
  )
  const turn = !making.has(n.id) && s.k !== 'cover' && (lesson || !bar) && <Choices plain id="dkTurn" look="dk-turn" label={br('turnT')} items={BRKEYS.map((k) => ({ title: br(k),
    about: br(`${k}D`), run: () => turnRest(k) }))}>{br('turn')} ▾</Choices>
  return (
    <div className="dk-bar" id="dkBar">
      {bar ? <><Ways n={n} />{lesson ? <>{turn}<i /></> : <>{depth}<Angles n={n} s={s} onWish={onWish} /></>}{see}</> : <>{!lesson && depth}{turn}<i /></>}
      <button type="button" id="dkTune" className="tk-link dk-tune" title={dw('barT')} aria-expanded={!!bar} onClick={() => choose('bar',
        !bar)}>{dw('tune')} {bar ? '▴' : '▾'}</button>
    </div>
  )
}
export function deepen(d: Depth): void { if (setDepth(d)) want({ level: d }) }
