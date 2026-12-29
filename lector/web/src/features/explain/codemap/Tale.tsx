import { useEffect, useLayoutEffect, useRef } from 'react'
import { Press } from '../../../shared/engines'
import { go } from '../../../shared/navigation'
import { look as looks } from '../../../shared/settings/look'
import { useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { drawMoving } from '../../../shared/ui/moving'
import { short } from '../../../shared/words'
import type { Session } from '../know'
import { kolaz, tkInks } from '../cards/bridge'
import { making, turnOfNode } from '../cards/nodes'
import { Art } from '../cards/Pictures'
import { CARDS } from '../cards/texts'
import type { DeckNode } from '../cards/types'
import { scenesOf, type Scene } from '../ways/scenes'
import { covered, uncover, uncovered } from '../ways/veil'
import { drawOnMap } from './draw'
import { mapPage } from './frame'
import { drawingOf, lookOf } from './look'
import { isDown } from './read'
import { install, light, stand, tear } from './show'
import { CODEMAP, whyNot } from './texts'
import type { Spots } from './types'

/* Under the map: the words of the step that is on it, or the places that light up, or what the agent does. */
function Moving({ v }: { v: object }) {
  const box = useRef<HTMLDivElement>(null), kind = useStore(looks), { lang } = useSettings()
  useLayoutEffect(() => {
    const e = box.current
    if (e) drawMoving(e.shadowRoot ?? e.attachShadow({ mode: 'open' }), v, { inks: kolaz() ? tkInks() : [], bleed: false, lang, own: [] }, e)
  }, [v, kind, lang])
  return <div className="wo-tpic has" ref={box} />
}
const Sign = ({ name, moves }: { name: string; moves?: boolean }) => <div className="wo-tpic"><Art name={name} size={200} moves={moves} /></div>

function Told({ n, i, s, down }: { n: DeckNode; i: number; s: Scene; down: boolean }) {
  const t = useTexts(CODEMAP), cards = useTexts(CARDS), v = s.lines.find((l) => l.v)?.v
  const say = <p className="wo-say" data-say="1">{s.lines.map((l, k) => <span key={k}>{l.t} </span>)}</p>
  const by = s.by && <p className="wo-at"><b>{cards[`by_${s.by}` as 'by_so']}</b></p>
  if (down) {
    return <><Sign name="curtain" /><div className="wo-sheet">{by}<button type="button" className="wo-turn" title={t.unveil} onClick={() => uncover()}><i>{t.puzzle}</i><b>{drawingOf(n)?.pull || '?'}</b></button>{say}</div></>
  }
  return (
    <>
      {v ? <Moving v={v} /> : <Sign name={s.f || Press.pick(`${s.title} ${s.points[0] ?? ''}`, null, Press.hash(n.id) + i)} />}
      <div className="wo-sheet">{by}<h2>{s.title}</h2>{say}{s.points[0] && <p className="wo-real"><b>{t.really}</b><span>{s.points.join(' ')}</span></p>}</div>
    </>
  )
}
function Places({ s, n, spots }: { s: Session; n: DeckNode; spots: Spots }) {
  const t = useTexts(CODEMAP), many = spots.places.length, edits = spots.kind === 'edits'
  const name = !many ? (n.turn || n.frag ? t.none : t.quiet) : edits ? (n.turn ? t.wrote : t.wroteAll)(many) : t.talks(many)
  return (
    <>
      <Sign name={edits ? 'domino' : 'key'} />
      <div className="wo-sheet">
        <h2>{name}</h2>
        {many > 0 && <div className="wo-spots" onMouseLeave={() => light(n)}>
          {spots.places.map((p, i) => <button key={i} type="button" className={p.status} title={p.status && t[p.status as 'added']} onMouseEnter={() => light(n,
            p)} onFocus={() => light(n, p)}
            onClick={() => void mapPage().then((it) => it?.select(p.m || p.t || ''))}>{p.name}</button>)}
        </div>}
        {spots.outside.length > 0 && <p className="wo-out">{t.outside} {spots.outside.map((x) => x.split('/').pop()).join(', ')}</p>}
        <div className="wo-tdo">
          <button type="button" className="btn" onClick={() => drawOnMap({ turn: turnOfNode(s, n), frag: n.frag, whole: !n.turn,
            parent: n.parent })}>{n.frag ? t.doWords : n.turn ? t.doIt : t.doAll}</button>
          <span>{t.hint}</span>
        </div>
      </div>
    </>
  )
}
function NoMap({ s, n }: { s: Session; n: DeckNode }) {
  const t = useTexts(CODEMAP), no = useStore(stand).no!, busy = no.setup?.state === 'running'
  /* somebody else has begun it, perhaps in archlens: the map opens when it is done */
  const running = useRef(false)
  useEffect(() => { if (busy && !running.current) { running.current = true; void install(s, n) } }, [busy, s, n])
  return (
    <>
      <Sign name="shell" />
      <div className="wo-sheet">
        <h2>{t.noMap}</h2>
        <p className="wo-doing">{no.setup?.state === 'failed' ? no.setup.detail : whyNot(t, no)}</p>
        {no.why === 'parsers' && <button type="button" className="btn" disabled={busy} onClick={() => { running.current = true; void install(s,
          n) }}>{busy ? t.installs : t.install}</button>}
      </div>
    </>
  )
}

export function Tale({ s, n, i }: { s: Session; n: DeckNode; i: number }) {
  const t = useTexts(CODEMAP), { no } = useStore(stand), look = lookOf(n), list = scenesOf(n), scene = list[i] as Scene | undefined, name = `${n.id}|map|${i}`
  const open = useStore(uncovered) === name, down = isDown(n, scene)
  useLayoutEffect(() => { if (down) covered.set(name); return () => { covered.set(''); uncovered.set('') } }, [down, name])
  useEffect(() => { if (open) tear(n, true) }, [open, n])
  const wait = (head: string, doing: string) => <><Sign name="lens" moves /><div className="wo-sheet">{head && <h2>{head}</h2>}<p className="wo-doing">{doing}</p></div></>
  const words = no && !scene ? <NoMap s={s} n={n} />
    : scene ? <Told key={name} n={n} i={i} s={scene} down={down} />
      : look.err ? (
          <>
            <Sign name="domino" />
            <div className="wo-sheet">
              <h2>{t.failed}</h2><p className="wo-doing">{look.err}</p>
              {look.signedOut && <button type="button" className="btn" onClick={() => go({ v: 'sets', d: 'model' })}>{t.connect}</button>}
              <button type="button" className="btn" onClick={() => drawOnMap(look.wish ?? {}, n)}>{t.retry}</button>
            </div>
          </>
        )
        : making.has(n.id) ? wait(n.frag ? `„${short(n.frag, 90)}”` : n.label ? short(n.label, 90) : t.making, look.doing || t.starts)
          : look.spots ? <Places s={s} n={n} spots={look.spots} /> : wait('', t.opening)
  return <div className={['wo-tale', down && 'veiled', !list.length && 'still'].filter(Boolean).join(' ')} id="woTale">{words}</div>
}
