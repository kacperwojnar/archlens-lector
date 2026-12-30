import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Deck } from 'lector:engine'
import { dw } from 'lector:forms'
import { Press } from '../../../shared/engines'
import { useKeys } from '../../../shared/keys'
import { look } from '../../../shared/settings/look'
import { useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { textsNow, useTexts } from '../../../shared/texts'
import { COMMON } from '../../../shared/texts/common'
import { IconButton } from '../../../shared/ui/controls'
import { Menu } from '../../../shared/ui/Menu'
import { MAP } from '../map/texts'
import { answerKey, askOver } from '../shots'
import { Bar, deepen } from './Bar'
import { kolaz, tkInks } from './bridge'
import { Layer, Slide } from './Card'
import { aheadOf, Cover, End, Wait } from './Cover'
import { Foot } from './Foot'
import { depthOf, homeOf, isDeck, isEach, isFractal, isLesson, isMap, isPlace, making, news, nodeOf, stopsOf, tellOf, turnOfNode } from './nodes'
import { drawNear } from './pens'
import { Art } from './Pictures'
import { closePanel, early, goTo, panel, setFull, viewOf, type Panel as Open } from './player'
import { lightUp, showMessage } from './quote'
import { hideTerm, term } from './term'
import { coded } from './Text'
import { CodeMap } from '../codemap/CodeMap'
import { hasMap } from '../codemap/info'
import { isTemp } from '../codemap/look'
import { MapFoot } from '../codemap/MapFoot'
import { stand } from '../codemap/show'
import { toMap, toWay } from '../codemap/turn'
import { menuOf } from './menu'
import { Road } from './Road'
import { LooseFoot } from './LooseFoot'
import { Thread } from './Thread'
import { CARDS } from './texts'
import { Ask } from '../read/Ask'
import { askHere } from '../read/edit'
import { Reading } from '../read/Reading'
import { onePage } from '../ever'
import { Top } from '../read/Top'
import { isTopic } from '../facts'
import { Each } from '../ways/Each'
import { Fractal } from '../ways/Fractal'
import { Arrive, WholeWay } from '../ways/Place'
import { Scene } from '../ways/Scene'
import { scenesOf } from '../ways/scenes'
import { flipped } from '../ways/veil'
import { turnTo } from '../ways/tell'
import { Faces, Unmade, WaysWait } from '../ways/Faces'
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
function Waiting({ p, n }: { p: Open; n: DeckNode | undefined }) {
  const t = useTexts(CARDS), it = useStore(early)[p.id]
  if (p.fail) return <div className="wo-sc wait"><Art name="lens" size={260} /><blockquote>{t.failed}</blockquote><p>{p.fail.why}</p><div><button type="button" className="btn" onClick={p.fail.again}>{t.again}</button><button type="button" className="sm" onClick={closePanel}>{dw('done')}</button></div></div>
  const asked = onePage() && isTopic(p.s.turns) ? p.s.turns[0].text : '' // what they typed stands there while nothing else is known
  const got = it?.got && <p className="dk-got"><b>{dw('gotK')}:</b> <span>{it.got}</span></p>
  return it?.kick ? <div className="wo-sc early"><p className="wo-kick">{t.inOne}</p><h1 className="kick" style={{ '--n': it.kick.length } as object}>{coded(it.kick)}</h1><p className="wo-soon"><Art name="card" size={96} moves />{it.eye || t.making}</p></div>
    : n?.tell && n.tell !== 'show' ? <WaysWait n={n} eye={it?.eye} />
      : asked ? <div className="wo-sc wait asks"><div><blockquote>{asked}</blockquote>{got}<p>{it?.eye || t.firstComes}</p></div><Art name="lens" size={300} moves /></div>
        : <div className="wo-sc wait"><Art name="lens" size={300} moves />{got}<p>{it?.eye || t.making}</p></div>
}

/** What the open one is called; a story by the place in which it happens. */
function nameIn(p: Open, n: DeckNode | undefined, where: string): string {
  const t = textsNow(CARDS)
  if (!n || (!isMap(n) && making.has(n.id) && !n.world)) return t.making
  if (isMap(n)) return where
  if (isPlace(n) && n.world!.place) return n.world!.place
  return homeOf(n.id) === p.s.tree.doc.rootId ? t.rootH : n.title
}
function Head({ p, n }: { p: Open; n: DeckNode | undefined }) {
  const t = useTexts(CARDS), map = useTexts(MAP), common = useTexts(COMMON), where = useStore(stand).name
  const next = n && isDeck(n) && !making.has(n.id) ? aheadOf(p.s, n) : null
  const menu = n ? menuOf(p, n) : []
  return (
    <div className="wo-top">
      {n && <Faces n={n} />}
      <Road p={p} n={n} name={nameIn(p, n, where)} next={next} />
      {menu.length > 0 && <Menu id="woMore" list="woMenu" label={map.more} items={menu} />}
      <IconButton icon="full" className="wo-full" id="woFull" label={t.full} onClick={() => setFull(!p.full)} />
      <IconButton icon="close" id="woClose" label={common.close} onClick={closePanel} />
    </div>
  )
}

/** Dark words are read on this colour, and not light ones. */
const light = (hex: string): boolean => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * 0.299 + g * 0.587 + b * 0.114 > 140 }
const inks = (): object => {
  if (!kolaz()) return {}
  const [a, b] = tkInks(), k = a === '#5b8fd6' || a === '#34aa45' ? b : a, tile = (x: string) => `${x} url(${Press.tile(x)}) 0 0/170px`
  return { '--wa': tile(a), '--wb': tile(b), '--hqk': k, '--hqon': light(k) ? '#171614' : '#fffef9' }
}

/** One stop of a story, or the page with all of them. */
function Told({ n, p, s }: { n: DeckNode; p: Open; s: CardStop }) {
  const flip = useStore(flipped)
  if (isEach(n)) return <Each n={n} p={p} />
  if (isFractal(n)) return <Fractal n={n} p={p} s={s} />
  if (s.k === 'cover') return <Arrive n={n} flip={flip} />
  if (s.k === 'end') return <WholeWay n={n} p={p} />
  const i = Number(s.id) - 1, scene = scenesOf(n)[i]
  return scene ? <Scene n={n} p={p} i={i} s={scene} /> : null
}

/** The explanation that is open beside the conversation. */
export function Panel() {
  const p = useStore(panel), [wish, setWish] = useState(false)
  useStore(news)
  useStore(look)
  useSettings()
  const n = p ? nodeOf(p.s, p.id) : undefined, deck = isDeck(n) ? n : undefined, list = n ? stopsOf(n) : [], s = list[p?.i ?? 0] as CardStop | undefined, card = s?.c
  const quote = s?.f?.s.q || card?.q || (n && isMap(n) ? n.frag : n && s?.k === 'scene' ? scenesOf(n)[p!.i - 1]?.q || n.frag : n && s?.k === 'part' ? n.world!.frac?.parts.find((x) => x.at === s.id)?.q || n.frag : ''), turn = p && n ? turnOfNode(p.s,
    n)?.id : undefined, page = !!deck && viewOf(deck) === 'page', read = onePage() && !!n && !isMap(n) && tellOf(n) === 'show'

  useEffect(() => { lightUp(turn, quote, true); return () => lightUp(undefined, '', false) }, [turn, quote])
  useEffect(() => { if (turn) showMessage(turn) }, [turn, p?.id])
  useEffect(() => { if (p && deck && card?.rich && !card.grows) drawNear(p.s, deck, s) })
  /* a finger moves the cards */
  const finger = useRef<{ x: number; y: number } | null>(null)

  useKeys((e) => {
    if (!p) return false
    if (answerKey(e.key)) return true
    if (e.key === 'Escape') { if (wish) setWish(false); else if (p.full) setFull(false); else closePanel(); return true }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { goTo(p.i + (e.key === 'ArrowLeft' ? -1 : 1)); return true }
    if (list.length && (e.key === 'Home' || e.key === 'End')) { goTo(e.key === 'Home' ? 0 : list.length - 1); return true }
    const key = e.key.toLowerCase()
    if (key === 'f') { setFull(!p.full); return true }
    if (key === 'g' && n && (isMap(n) || hasMap())) { if (isMap(n)) toWay(p.s, n); else toMap(p.s, n); return true }
    if (key === 'w' && n && !isMap(n)) { turnTo(tellOf(n) === 'show' ? 'world' : 'show'); return true }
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
  const code = isMap(n) ? n : undefined
  const stage = code ? null : p.fail || !n || !s ? (n?.of || (n && isTemp(n))) && !p.fail && !making.has(n.id) ? <Unmade n={n} p={p} /> : <Waiting p={p} n={n} />
    : !deck ? <Told key={`${homeOf(n.id)}|${isFractal(n) ? '' : s.id}`} n={n} p={p} s={s} />
    : page ? <Reading key={p.id} n={deck} p={p} list={list} />
      : s.k === 'card' ? <Slide key={`${p.id}|${s.id}|${depthOf(deck)}`} n={deck} s={s} move={p.move} />
        : <Layer key={`${p.id}|${s.id}`} name={s.k === 'cover' ? `ds-cover${isLesson(deck) ? ' dk-learns' : ''}` : s.k === 'end' ? 'ds-end' : 'ds-waits gb'} move={p.move}>
            {s.k === 'cover' ? <Cover n={deck} p={p} /> : s.k === 'end' ? <End n={deck} p={p} onWish={() => setWish(true)} /> : <Wait n={deck} j={s.job!} />}
          </Layer>
  return (
    <>
    <section className={['wo', p.full && 'full', read && isTopic(p.s.turns) && 'alone'].filter(Boolean).join(' ')} id="wo" style={inks()}>
      {read ? <Top p={p} n={n} name={nameIn(p, n, '')} /> : <Head p={p} n={n} />}
      {deck && s && !read && <Bar n={deck} s={s} onWish={() => setWish(true)} />}
      {!code && <div className="wo-stage" id="woStage"
        onPointerDown={touched} onPointerUp={lifted}
        onPointerCancel={() => { finger.current = null }}>{stage}</div>}
      <CodeMap p={p} n={code} />
      {code ? <MapFoot key={code.id} p={p} n={code} list={list} /> : read && deck && s ? <Ask key={homeOf(p.id)} p={p} n={deck} />
        : n && s && <Foot key={homeOf(p.id)} p={p} n={n} list={list} wish={wish} setWish={setWish} />}
      {!code && n && !s && !p.fail && !making.has(n.id) && <LooseFoot p={p} n={n} />}
      <TermBox onAsk={(q) => { if (read && deck) askHere(deck, q); else askOver(homeOf(p.id), q) }} />
    </section>
    <Thread on={!!turn && !!quote} at={`${p.id}|${p.i}`} />
    </>
  )
}
