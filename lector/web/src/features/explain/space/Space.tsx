import { useEffect, useMemo, useState } from 'react'
import { useKeys } from '../../../shared/keys'
import { useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { textsNow, useTexts } from '../../../shared/texts'
import { COMMON } from '../../../shared/texts/common'
import { IconButton } from '../../../shared/ui/controls'
import { Icon, type IconName } from '../../../shared/ui/Icon'
import { Menu, type MenuItem } from '../../../shared/ui/Menu'
import { short } from '../../../shared/words'
import { toggleReading } from '../cards/aloud'
import { Controls } from '../cards/Controls'
import { Foot } from '../cards/Foot'
import { menuOf } from '../cards/menu'
import { homeOf, isFractal, isMap, making, news, nodeOf, stopsOf } from '../cards/nodes'
import { early, panel, type Panel } from '../cards/player'
import type { DeckNode } from '../cards/types'
import { isTopic } from '../facts'
import type { Session } from '../know'
import { places } from '../live'
import { grownOf, toldCount } from '../map/change'
import { MAP } from '../map/texts'
import { Ask } from '../map/ThoughtMap'
import { session, whenRead } from '../session'
import { turnTo } from '../ways/tell'
import { WAYS } from '../ways/texts'
import { Chambers } from './Chambers'
import { Flow } from './Flow'
import { Fold } from './Fold'
import { Golden } from './Golden'
import { goThere, leaveSpace, openSpace, splitUp, standsAt } from './place'
import { chooseView, closeSpace, space, viewNow, VIEWS, type View } from './state'
import { SPACE } from './texts'
import { kidsOf, last, thingAt, thingsOf, up, type Thing } from './things'
import type { Shown } from './view'
import { Zoom } from './Zoom'
import './space.css'
import './views.css'

/* Everything that was explained in one conversation as one fractal, over the whole page: one goes in, sideways and out again, and always sees the same shape.
   How it moves is chosen above it. */
const SIGN: Record<View, IconName> = { flow: 'shell', zoom: 'inside', golden: 'golden', fold: 'fold', shell: 'beside' }
const VIEW: Record<View, (x: Shown) => React.JSX.Element> = { flow: Flow, zoom: Zoom, golden: Golden, fold: Fold, shell: Chambers }

/** From the conversation to where they are. */
function Trail({ things, at, go }: Pick<Shown, 'things' | 'at' | 'go'>) {
  const t = useTexts(SPACE), way = at.split('.').filter(Boolean).map((_, i, all) => all.slice(0, i + 1).join('.')), far = way.length > 4
  const step = (x: string) => {
    const it = thingAt(things, x), name = short(it.n, 34)
    return <span key={x || 'all'}>{x && '› '}{x === at ? <b aria-current="step">{name}</b> : <button type="button" className="tk-link" title={it.h} onClick={() => go(x)}>{name}</button>}</span>
  }
  /* on a narrow screen the inner end of it matters most */
  return <nav ref={(e) => { if (e) e.scrollLeft = e.scrollWidth }} className="sp-trail" id="spTrail" aria-label={t.trail}>{step('')}{far && <span>› …</span>}{(far ? way.slice(-3) : way).map(step)}</nav>
}
/** The same explanation in another way, and what else can be done with it. */
function itemsOf(p: Panel, n: DeckNode): MenuItem[] {
  const t = textsNow(SPACE), ways = textsNow(WAYS), own = nodeOf(p.s, homeOf(n.id)) ?? n, away = (title: string, about: string, tell: 'show' | 'all' | 'world') => ({ title, about, run: () => { closeSpace(); turnTo(tell) } })
  if (making.has(n.id) || isMap(n)) return []
  return [
    ...(isFractal(n) ? [away(ways.tellShow, t.pageD, 'show')] : [{ title: t.page, about: t.pageD, run: closeSpace },
      { title: t.split, about: t.splitD, run: () => splitUp(p.s, own) }]),
    away(ways.allK, '', 'all'), away(ways.worldK, '', 'world'), ...menuOf(p, n),
  ]
}
function Bar({ things, at, go, p, n, onAsk }: Pick<Shown, 'things' | 'at' | 'go'> & { p: Panel | null; n?: DeckNode; onAsk: () => void }) {
  const t = useTexts(SPACE), i = things.findIndex((x) => x.at === at), list = n?.world ? stopsOf(n) : []
  return (
    <div className="sp-foot">
      <IconButton icon="up" id="spOut" off={!at} label={t.goOut} onClick={() => go(up(at))} />
      {p && n && list.length > 1 ? <Controls p={p} n={n} list={list} /> : <>
        <IconButton icon="last" id="woPrev" off={i < 1} label={t.before} onClick={() => go(things[i - 1].at)} />
        <span id="woCount">{t.count(i + 1, things.length)}</span>
        <IconButton icon="next" id="woNextB" off={i + 1 >= things.length} label={t.after} onClick={() => go(things[i + 1].at)} />
      </>}
      <button type="button" className="sm hard" id="spAsk" title={`${t.askD} (Q)`} onClick={onAsk}>{t.ask}</button>
    </div>
  )
}

export function Space({ s }: { s: Session }) {
  const t = useTexts(SPACE), common = useTexts(COMMON), map = useTexts(MAP), state = useStore(space), p = useStore(panel), many = useStore(news), soon = useStore(early),
    [asks, setAsks] = useState<string | null>(null), [wish, setWish] = useState(false)
  const near = useStore(places), { lang } = useSettings(), view = viewNow(), n = p ? nodeOf(p.s, p.id) : undefined
  /* the tree is changed in place, and `news` and `places` count that */
  const things = useMemo(() => thingsOf(grownOf(s), n?.of ? n : undefined, isTopic(s.turns)).map((x): Thing => (x.gen && soon[x.node]?.kick ? { ...x, h: soon[x.node].kick! } : x)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s, n, many, near, soon, lang])
  const at = standsAt(things, state, p), x = thingAt(things, at), go = (to: string) => goThere(s, thingAt(things, to)), kids = kidsOf(things, at), i = things.indexOf(x),
    Way = VIEW[view]
  /* the field belongs to the place where it was opened */
  const ask = asks === at
  const told = !!p && !!n?.world && homeOf(p.id) === x.node && x.kind !== 'some' ? n : undefined
  useKeys((e) => {
    if (e.key === 'Escape') { if (ask) setAsks(null); else leaveSpace(); return true }
    if (e.key === 'ArrowDown') { if (kids.length) go(kids[0].at); return true }
    if (e.key === 'ArrowUp') { if (at) go(up(at)); return true }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const to = things.at(e.key === 'ArrowLeft' ? Math.max(0, i - 1) : Math.min(things.length - 1, i + 1)); if (to && to !== x) go(to.at); return true }
    if (e.key === 'Home') { go(''); return true }
    if (/^[1-9]$/.test(e.key)) { const kid = kids.find((k) => last(k.at) === Number(e.key)); if (kid) go(kid.at); return true }
    if (ask) return false
    if (e.key === ' ' && told && !(e.target as Element).closest('button,a,summary')) { toggleReading(); return true }
    if (e.key.toLowerCase() === 'q') { setAsks(at); return true }
    return false
  })
  useEffect(() => { if (ask) document.getElementById('woQ')?.focus({ preventScroll: true }) }, [ask])
  return (
    <section className="wo space" id="wo">
      <div className="wo-top">
        <Trail things={things} at={at} go={go} />
        <div className="seg sp-views" role="group" aria-label={t.view}>
          {VIEWS.map((v) => <button key={v} type="button" id={`sp_${v}`} title={`${t[`v_${v}`]}. ${t[`vD_${v}`]}`} aria-label={t[`v_${v}`]} aria-pressed={v === view} onClick={() => chooseView(v)}><Icon name={SIGN[v]} /><span>{t[`v_${v}`]}</span></button>)}
        </div>
        {told && <Menu id="woMore" list="woMenu" label={map.more} items={itemsOf(p!, told)} />}
        <IconButton icon="close" id="woClose" label={common.close} onClick={leaveSpace} />
      </div>
      <div className="sp-stage" id="woStage" data-at={at} onPointerDown={(e) => { if (!e.currentTarget.classList.contains('marking')) setAsks(null) }}><Way s={s} things={things} at={at} go={go} /></div>
      <Bar things={things} at={at} go={go} p={told ? p : null} n={told} onAsk={() => setAsks(at)} />
      {ask && <div className="sp-ask">{told ? <Foot key={homeOf(p!.id)} p={p!} n={told} list={stopsOf(told)} wish={wish} setWish={setWish} /> : <Ask s={s} from={x.kind === 'near' ? x.node : ''} />}</div>}
    </section>
  )
}

/** Beside the name of the conversation, once something is explained in it. */
export function SpaceButton() {
  const t = useTexts(SPACE), s = useStore(session)
  useStore(news)
  useStore(places)
  useKeys((e) => { if (e.key.toLowerCase() !== 'z' || !s || !toldCount(s)) return false; whenRead(openSpace); return true })
  if (!s || !toldCount(s)) return null
  return <button type="button" className="sm" id="tkSpaceB" title={`${t.nameD} (Z)`} onClick={() => whenRead(openSpace)}><Icon name="shell" /><span>{t.name}</span></button>
}
