import { useState, type ReactNode } from 'react'
import { Deck } from 'lector:engine'
import { dw } from 'lector:forms'
import { BR, br } from 'lector:texts'
import { CREW } from '../../../shared/lesson/texts'
import { choose, useSettings } from '../../../shared/settings/settings'
import { useTexts } from '../../../shared/texts'
import { Choice } from '../../../shared/ui/controls'
import { DropMenu } from '../../../shared/ui/Menu'
import { isBrief, onePage } from '../ever'
import { dkPlan } from './bridge'
import { CARDS } from './texts'
import type { Depth } from './types'

/* How things are explained: chosen once, in the settings or where somebody is about to ask. An answer in its place comes first; the ways that always open cards, slides or a story
   stand
   behind it, each under its name. */
const WAYS = ['aim', 'real', 'learn', 'quick', 'show', 'easy', 'see', 'facts', 'recall', 'deep', 'own', 'slides', 'world', 'fractal'] as const
/* on one page: what comes right under the text, what opens a page of its own, and what is told in another way altogether */
const GROUPS = [['', ['aim']], ['wayShort', ['quick', 'real']], ['wayPage', ['show', 'easy', 'see', 'facts', 'recall', 'deep', 'own']], ['wayOther', ['learn', 'slides', 'world', 'fractal']]] as const
type Way = (typeof WAYS)[number]
const DEPTH: Partial<Record<string, Depth>> = { easy: 'easy', deep: 'deep' }

function Line({ name, about, children }: { name: string; about?: string; children: ReactNode }) {
  return <div className="dk-mr"><b>{name}</b>{children}{about && <small>{about}</small>}</div>
}
/** Own depth, length and angles. Whoever changes one of them has a way of their own from then on. */
function Mixer({ way }: { way: string }) {
  const now = useSettings(), who = BR.who.includes(String(now.who)) ? String(now.who) : '', { len, angles } = dkPlan(way), own = dkPlan('own')
  const save = (some: Partial<typeof own>) => { choose('mix', { ...own, ...some }); choose('tell', 'own') }, view = ['slides',
    'page'].includes(String(now.view)) ? String(now.view) : 'auto'
  const turn = (a: string) => save({ angles: angles.includes(a) ? angles.filter((x) => x !== a) : [...angles, a].slice(-5) })
  return (
    <div className="dk-mix">
      <Line name={dw('depth')} about={who ? dw(`${who}T`) : br('sWhoD')}><Choice label={dw('depth')} now={who} options={[['', br('sAuto')], ...Deck.DEPTHS.map((d): [string,
        string] => [d, dw(d)])]} onChoose={(v) => choose('who', v)} /></Line>
      <Line name={dw('len')} about={(dw('lenT') as unknown as Record<string, string>)[len]}><Choice label={dw('len')} now={len} options={[['short', dw('short')], ['mid',
        dw('normal')], ['long', dw('long')]]} onChoose={(v) => save({ len: v })} /></Line>
      <Line name={dw('first')} about={angles.length ? '' : dw('firstT')}>
        <div className="dk-chips">{Object.keys(Deck.ANGLES).filter((a) => a !== 'own').map((a) => <button key={a} type="button" className="dk-a" title={dw(`${a}_d`)} aria-pressed={angles.includes(a)} onClick={() => turn(a)}>{dw(a)}</button>)}</div>
      </Line>
      <Line name={dw('view')} about={dw(`${view}T`)}><Choice label={dw('view')} now={view} options={['auto', 'slides', 'page'].map((v): [string, string] => [v,
        dw(v)])} onChoose={(v) => choose('view', v)} /></Line>
    </div>
  )
}
function Crew() {
  const t = useTexts(CREW), { crew } = useSettings()
  return <div className="dk-mix"><Line name={t.how} about={crew ? t.crewAbout : t.nowAbout}><Choice label={t.how} now={crew ? 'crew' : 'now'} options={[['now', t.now], ['crew',
    t.crew]]} onChoose={(v) => choose('crew', v === 'crew')} /></Line></div>
}

const setWay = (w: string) => { choose('tell', w); const d = DEPTH[w]; if (d) choose('depth', d) }
/** The name of a way and what it does; some of them mean a page now, and cards for who has chosen those. */
export function wayTexts(t: ReturnType<typeof useTexts<(typeof CARDS)['pl']>>, w: Way): [string, string] {
  const one = onePage()
  if (one && w === 'show') return [t.wayName_page, t.wayD_page]
  if (one && w === 'aim') return [t.way_aim, t.wayD_aimPage]
  return [t[`way_${w}`], one && w === 'quick' ? t.wayD_quickPage : t[`wayD_${w}`]]
}
/** Beside the question about a conversation: a list of all of them. */
export function WayMenu({ label }: { label: string }) {
  const t = useTexts(CARDS), now = String(useSettings().tell), [name] = wayTexts(t, now as Way)
  return <DropMenu bare id="tkWayMenu" button="tkWay" look="sm" title={label} label={`${label}: ${name}`} name={`${name} ▾`} items={WAYS.map((w) => ({ title: wayTexts(t, w)[0],
    about: wayTexts(t, w)[1], run: () => setWay(w), on: w === now }))} />
}

/** all: every way is shown at once. */
export function WayPick({ all = false, label }: { all?: boolean; label: string }) {
  const t = useTexts(CARDS), { tell } = useSettings(), now = String(tell), [every, setEvery] = useState(all), [tune, setTune] = useState(false), brief = isBrief(),
    more = every || !brief, or = t.wayOr
  const pick = (w: string) => { setWay(w); if (w === 'own') setTune(true) }
  const one = (w: Way) => <button key={w} type="button" className="dk-a" title={wayTexts(t, w)[1]} aria-pressed={w === now} onClick={() => pick(w)}>{wayTexts(t, w)[0]}</button>
  if (onePage()) {
    return (
      <div className="dk-pick wy">
        <div className="wy-all" role="group" aria-label={label}>{GROUPS.map(([k, list]) => <div key={k} className="dk-ways">{k && <i>{t[k]}</i>}{list.map(one)}</div>)}</div>
        <p>{wayTexts(t, now as Way)[1]}</p>
        {now === 'slides' && <Crew />}
        {now === 'own' && <Mixer way={now} />}
      </div>
    )
  }
  return (
    <div className="dk-pick">
      <div className="dk-ways" role="group" aria-label={label}>
        {WAYS.filter((w) => more || w === 'aim' || w === 'quick').map((w) => <span key={w} style={{ display: 'contents' }}>{w === 'show' && <i className="dk-or">{or}</i>}<button type="button" className="dk-a" title={t[`wayD_${w}`]} aria-pressed={w === now} onClick={() => pick(w)}>{t[`way_${w}`]}</button></span>)}
        {!more && <button type="button" className="tk-link" aria-expanded={false} onClick={() => setEvery(true)}>{or.replace(':', '…')}</button>}
      </div>
      <p>{t[`wayD_${now}` as 'wayD_aim']}</p>
      {now === 'slides' ? <Crew /> : !brief && <><button type="button" className="tk-link" title={dw('tuneT')} aria-expanded={tune} onClick={() => setTune(!tune)}>{dw('tune')} {tune ? '▴' : '▾'}</button>{tune && now !== 'world' && now !== 'fractal' && <Mixer way={now} />}</>}
    </div>
  )
}
/** The way that holds now, in a sentence, where somebody is about to ask. */
export function WayNow({ how, change }: { how: string; change: string }) {
  const t = useTexts(CARDS), now = String(useSettings().tell), [open, setOpen] = useState(false)
  if (open) return <><h2>{how}</h2><WayPick all label={how} /></>
  return <p><b>{wayTexts(t, now as Way)[0]}. </b>{wayTexts(t, now as Way)[1]} <button type="button" className="tk-link" onClick={() => setOpen(true)}>{change}</button></p>
}
