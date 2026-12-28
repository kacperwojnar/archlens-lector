import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Deck } from 'lector:engine'
import { dw } from 'lector:forms'
import { Press } from '../../../shared/engines'
import { useKeys } from '../../../shared/keys'
import { look } from '../../../shared/settings/look'
import { useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { COMMON } from '../../../shared/texts/common'
import { IconButton } from '../../../shared/ui/controls'
import { Menu } from '../../../shared/ui/Menu'
import { short } from '../../../shared/words'
import { remove } from '../map/change'
import { MAP } from '../map/texts'
import { answerKey, askOver } from '../shots'
import { br } from 'lector:texts'
import { Bar, deepen } from './Bar'
import { kolaz, tkInks } from './bridge'
import { Layer, Slide } from './Card'
import { aheadOf, Cover, End, Wait } from './Cover'
import { Foot } from './Foot'
import { depthOf, isDeck, isLesson, making, news, nodeOf, stopsOf, turnOfNode, wayUp } from './nodes'
import { drawNear } from './pens'
import { Art } from './Pictures'
import { closePanel, early, goTo, openNode, panel, setFull, viewOf, type Panel as Open } from './player'
import { lightUp } from './quote'
import { hideTerm, term } from './term'
import { coded } from './Text'
import { CARDS } from './texts'
import { Page } from './Page'
import type { CardStop, DeckNode } from './types'

/** A word that is explained where it stands. */
function TermBox({ onAsk }: { onAsk: (q: string) => void }) {
  const t = useTexts(CARDS), it = useStore(term), box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const e = box.current
    if (!e || !it) return
    e.style.left = `${Math.max(8, Math.min(innerWidth - e.offsetWidth - 8, it.at.left + it.at.width / 2 - e.offsetWidth / 2))}px`
    e.style.top = `${it.at.top - e.offsetHeight - 10 < 8 ? it.at.bottom + 10 : it.at.top - e.offsetHeight - 10}px`
  }, [it])
  useEffect(() => {
    if (!it) return
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) hideTerm() }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [it])
  useKeys((e) => { if (e.key !== 'Escape') return false; hideTerm(); return true }, !!it)
  if (!it) return null
  return <div className="sh-tip" role="tooltip" ref={box}>{it.name && <b>{it.name}</b>}<span>{it.text}</span>{it.ask && <button type="button" className="tk-link" onClick={() => { hideTerm(); onAsk(it.ask!) }}>{t.askThis}</button>}</div>
}

/** Before the first card is there: the first sentence as soon as it is known. */
function Waiting({ p }: { p: Open }) {
  const t = useTexts(CARDS), it = useStore(early)[p.id]
  if (p.fail) return <div className="wo-sc wait"><Art name="lens" size={260} /><blockquote>{t.failed}</blockquote><p>{p.fail.why}</p><div><button type="button" className="btn" onClick={p.fail.again}>{t.again}</button><button type="button" className="sm" onClick={closePanel}>{dw('done')}</button></div></div>
  return it?.kick ? <div className="wo-sc early"><p className="wo-kick">{t.inOne}</p><h1 className="kick" style={{ '--n': it.kick.length } as object}>{coded(it.kick)}</h1><p className="wo-soon"><Art name="card" size={96} moves />{it.eye || t.making}</p></div>
    : <div className="wo-sc wait"><Art name="lens" size={300} moves /><p>{it?.eye || t.making}</p></div>
}

function Head({ p, n }: { p: Open; n: DeckNode | undefined }) {
  const t = useTexts(CARDS), map = useTexts(MAP), common = useTexts(COMMON), root = p.s.tree.doc.rootId, up = n ? wayUp(p.s, n).filter((x) => x.world) : []
  const next = n && isDeck(n) && !making.has(n.id) ? aheadOf(p.s, n) : null
  return (
    <div className="wo-top">
      <p className={up.length || next ? 'wo-place way' : 'wo-place'} id="woPlace">
        {up.map((x) => <span key={x.id} style={{ display: 'contents' }}><button type="button" className="wo-up" onClick={() => openNode(x.id)}>{x.id === root ? t.rootH : x.title}</button><i>›</i></span>)}
        <span>{!n?.world ? t.making : n.id === root ? t.rootH : n.title}</span>
        {next && <><i>›</i><button type="button" className="wo-up wo-ahead" title={next.why || next.t} onClick={next.go}><i>{br('nextK')} </i>{short(next.t, 44)}</button></>}
      </p>
      {n && n.id !== root && !making.has(n.id) && <Menu label={map.more} items={[{ title: map.del, about: map.delD, run: () => remove(p.s, n), danger: true }]} />}
      <IconButton icon="full" className="wo-full" label={t.full} onClick={() => setFull(!p.full)} />
      <IconButton icon="close" label={common.close} onClick={closePanel} />
    </div>
  )
}

const inks = (): object => {
  if (!kolaz()) return {}
  const [a, b] = tkInks(), tile = (x: string) => `${x} url(${Press.tile(x)}) 0 0/170px`
  return { '--wa': tile(a), '--wb': tile(b), '--hqk': a === '#5b8fd6' || a === '#34aa45' ? b : a }
}

/** The explanation that is open beside the conversation. */
export function Panel() {
  const p = useStore(panel), [wish, setWish] = useState(false)
  useStore(news)
  useStore(look)
  useSettings()
  const n = p ? nodeOf(p.s, p.id) : undefined, deck = isDeck(n) ? n : undefined, list = deck ? stopsOf(deck) : [], s = list[p?.i ?? 0] as CardStop | undefined, card = s?.c
  const quote = s?.f?.s.q || card?.q || '', turn = p && deck ? turnOfNode(p.s, deck)?.id : undefined, page = !!deck && viewOf(deck) === 'page'

  useEffect(() => { lightUp(turn, quote, true); return () => lightUp(undefined, '', false) }, [turn, quote])
  useEffect(() => { if (p && deck && card?.rich && !card.grows) drawNear(p.s, deck, s) })
  /* a finger moves the cards */
  const finger = useRef<{ x: number; y: number } | null>(null)

  useKeys((e) => {
    if (!p) return false
    if (answerKey(e.key)) return true
    if (e.key === 'Escape') { if (wish) setWish(false); else if (p.full) setFull(false); else closePanel(); return true }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { goTo(p.i + (e.key === 'ArrowLeft' ? -1 : 1)); return true }
    if (!deck || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return false
    const by = e.key === 'ArrowUp' ? -1 : 1
    if (page || isLesson(deck) || card?.rich) { document.querySelector('#woStage .wo-sc')?.scrollBy({ top: by * 140, behavior: 'smooth' }); return true }
    const d = Deck.DEPTHS[Deck.DEPTHS.indexOf(depthOf(deck)) + by]
    if (d) deepen(d)
    return true
  })
  const touched = (e: PointerEvent) => {
    const free = e.pointerType !== 'mouse' && !page && !(e.target as Element).closest('input,pre,.bk-wrap,.bk-line,.df-plane,.df-plot')
    finger.current = free ? { x: e.clientX, y: e.clientY } : null
  }
  const lifted = (e: PointerEvent) => {
    const f = finger.current, x = e.clientX - (f?.x ?? 0), y = e.clientY - (f?.y ?? 0)
    finger.current = null
    if (f && p && Math.abs(x) > 56 && Math.abs(x) > Math.abs(y) * 1.6) goTo(p.i + (x < 0 ? 1 : -1))
  }
  if (!p) return null
  const stage = !deck || !s ? <Waiting p={p} />
    : page ? <Page key={p.id} n={deck} p={p} list={list} onWish={() => setWish(true)} />
      : s.k === 'card' ? <Slide key={`${p.id}|${s.id}|${depthOf(deck)}`} n={deck} s={s} move={p.move} />
        : <Layer key={`${p.id}|${s.id}`} name={s.k === 'cover' ? `ds-cover${isLesson(deck) ? ' dk-learns' : ''}` : s.k === 'end' ? 'ds-end' : 'ds-waits gb'} move={p.move}>
            {s.k === 'cover' ? <Cover n={deck} p={p} /> : s.k === 'end' ? <End n={deck} p={p} onWish={() => setWish(true)} /> : <Wait n={deck} j={s.job!} />}
          </Layer>
  return (
    <section className={p.full ? 'wo full' : 'wo'} id="wo" style={inks()}>
      <Head p={p} n={n} />
      {deck && s && <Bar n={deck} s={s} onWish={() => setWish(true)} />}
      <div className="wo-stage" id="woStage"
        onPointerDown={touched} onPointerUp={lifted}
        onPointerCancel={() => { finger.current = null }}>{stage}</div>
      {deck && s && <Foot key={p.id} p={p} n={deck} list={list} wish={wish} setWish={setWish} />}
      <TermBox onAsk={(q) => askOver(p.id, q)} />
    </section>
  )
}
